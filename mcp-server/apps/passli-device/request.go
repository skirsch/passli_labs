// Signed requests to Passli.

package device

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
)

type Refused struct {
	Status     int
	Code       string
	Reason     string
	Detail     string
	RetryAfter time.Duration
	Unknown    bool
}

func (e *Refused) StillOpen() bool { return e.Unknown || e.Status == 429 || e.Status >= 500 }

func (r *Refused) Error() string { return r.Detail }

type signedRequest struct {
	method, path string
	body         []byte
	header       http.Header
}

func newID() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	b[6], b[8] = b[6]&15|64, b[8]&63|128
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}

func signRequest(sign func([]byte) ([]byte, error), keyID, method, path string, body []byte) (signedRequest, error) {
	hash := sha256.Sum256(body)
	digest := "sha-256=:" + base64.StdEncoding.EncodeToString(hash[:]) + ":"
	parameters := fmt.Sprintf(`("@method" "@target-uri" "content-digest");created=%d;nonce="%s";keyid="%s";alg="ecdsa-p256-sha256";tag="passli-v1"`, time.Now().Unix(), newID(), keyID)
	signature, e := sign([]byte("\"@method\": " + method + "\n\"@target-uri\": " + service + path + "\n\"content-digest\": " + digest + "\n\"@signature-params\": " + parameters))
	if e != nil {
		return signedRequest{}, e
	}
	header := http.Header{"Content-Digest": {digest}, "Signature-Input": {"passli=" + parameters}, "Signature": {"passli=:" + base64.StdEncoding.EncodeToString(signature) + ":"}}
	if len(body) > 0 {
		header.Set("Content-Type", "application/json")
	}
	return signedRequest{method, path, body, header}, nil
}

const createdRecord = `{"domain":"passli:created-agent:v1","record":{`

var requestText = regexp.MustCompile(`\A"@method": [A-Z]{3,7}\n"@target-uri": https://api\.passli\.app/v1/[!-~]*\n"content-digest": sha-256=:[A-Za-z0-9+/=]{44}:\n"@signature-params": \("@method" "@target-uri" "content-digest"\);created=[0-9]+;nonce="[0-9a-f-]{36}";keyid="[A-Za-z0-9_:/-]+";alg="ecdsa-p256-sha256";tag="passli-v1"\z`)

func maySign(message []byte) bool {
	return requestText.Match(message) || bytes.HasPrefix(message, []byte(createdRecord)) || bytes.HasPrefix(message, frame(statementFormat+olderKind.version)) || bytes.HasPrefix(message, frame(statementFormat+mlKemKind.version))
}

func send(ctx context.Context, transport http.RoundTripper, origin string, call signedRequest) ([]byte, error) {
	request, e := http.NewRequestWithContext(ctx, call.method, origin+call.path, bytes.NewReader(call.body))
	if e != nil {
		return nil, e
	}
	request.Header = call.header.Clone()
	client := http.Client{Transport: transport, Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, e := client.Do(request)
	if e != nil {
		return nil, fmt.Errorf("Passli can't be reached: %w", e)
	}
	defer response.Body.Close()
	b, e := io.ReadAll(io.LimitReader(response.Body, 4<<20))
	if e != nil {
		return nil, fmt.Errorf("Passli can't be reached: %w", e)
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		var problem struct {
			Code   string `json:"code"`
			Reason string `json:"reason"`
			Detail string `json:"detail"`
		}
		_ = json.Unmarshal(b, &problem)
		refused := &Refused{Status: response.StatusCode, Code: problem.Code, Reason: problem.Reason, Detail: errorText(response.StatusCode, problem.Detail), RetryAfter: RetryAfter(response.Header)}
		refused.Unknown = problem.Code == "unavailable" && !strings.HasPrefix(problem.Detail, "Nothing was done")
		return b, refused
	}
	return b, nil
}

const repeats = 3

func sendSurely(ctx context.Context, transport http.RoundTripper, origin string, call signedRequest) ([]byte, error) {
	var pace Pace
	unsure := false
	for sent := 0; ; sent++ {
		answer, e := send(ctx, transport, origin, call)
		if e == nil {
			return answer, nil
		}
		var refused *Refused
		var asked time.Duration
		again := false
		if errors.As(e, &refused) {
			asked = refused.RetryAfter
			again = refused.Unknown || unsure && refused.Reason == "REQUEST_NONCE_USED"
			if unsure && (refused.Status >= 500 || refused.Status == http.StatusTooManyRequests || again) {
				refused.Unknown = true
			}
			if refused.Unknown && (again || refused.Code == "unavailable") {
				refused.Detail = "Passli didn't confirm in time whether this was done"
			}
		} else {
			again = sent == 0
		}
		unsure = unsure || again
		if !again || sent == repeats || ctx.Err() != nil {
			return answer, e
		}
		if refused == nil {
			continue
		}
		select {
		case <-ctx.Done():
			return answer, e
		case <-time.After(pace.Wait(min(asked, 10*time.Second))):
		}
	}
}

func (d *Device) Do(ctx context.Context, method, path string, body []byte) ([]byte, error) {
	if !strings.HasPrefix(path, "/v1/") {
		return nil, fmt.Errorf("The path must start with /v1/")
	}
	call, e := signRequest(d.keys.sign, d.saved.Account+"/"+d.Device, method, path, body)
	if e != nil {
		return nil, e
	}
	if secret, e := d.saved.openingSecret(); e == nil {
		call.header.Set(openingHeader, openingValue(secret, d.saved.Account, time.Now()))
	}
	return sendSurely(ctx, d.Transport, d.Origin(), call)
}
