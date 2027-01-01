// Waits for the phone.

package device

import (
	"bufio"
	"context"
	"math/rand/v2"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	longestPace = time.Minute
	quietLimit  = 65 * time.Second
	SteadyLink  = time.Minute
	longestAsk  = time.Hour
)

type Pace struct{ next time.Duration }

func (p *Pace) Wait(asked time.Duration) time.Duration {
	if p.next == 0 {
		p.next = time.Second
	}
	own := time.Duration(float64(p.next) * (0.8 + rand.Float64()*0.4))
	p.next = min(p.next*3/2, longestPace)
	if asked > own {
		return asked + time.Duration(rand.Float64()*0.2*float64(asked))
	}
	return own
}

func RetryAfter(header http.Header) time.Duration {
	value := header.Get("Retry-After")
	if seconds, err := strconv.ParseFloat(value, 64); err == nil && seconds > 0 {
		return time.Duration(min(seconds, longestAsk.Seconds()) * float64(time.Second))
	}
	if at, err := http.ParseTime(value); err == nil {
		return max(0, min(time.Until(at), longestAsk))
	}
	return 0
}

type ChangeLink struct {
	News  chan struct{}
	Ended chan time.Duration
	Began time.Time
}

func Listen(ctx context.Context, transport http.RoundTripper, origin, ticket string) *ChangeLink {
	link := &ChangeLink{News: make(chan struct{}, 1), Ended: make(chan time.Duration, 1), Began: time.Now()}
	go func() {
		asked := time.Duration(0)
		defer func() { link.Ended <- asked }()
		ctx, cancel := context.WithCancel(ctx)
		defer cancel()
		quiet := time.AfterFunc(quietLimit, cancel)
		defer quiet.Stop()
		request, err := http.NewRequestWithContext(ctx, "GET", origin+"/api/session/events?continuous=1", nil)
		if err != nil {
			return
		}
		request.Header.Set("Authorization", "Bearer "+ticket)
		stream := http.Client{Transport: transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		response, err := stream.Do(request)
		if err != nil {
			return
		}
		defer response.Body.Close()
		if response.StatusCode != 200 || !strings.HasPrefix(response.Header.Get("Content-Type"), "text/event-stream") {
			asked = RetryAfter(response.Header)
			return
		}
		tell := func() {
			select {
			case link.News <- struct{}{}:
			default:
			}
		}
		tell()
		for lines := bufio.NewScanner(response.Body); lines.Scan(); {
			quiet.Reset(quietLimit)
			if strings.HasPrefix(lines.Text(), "data:") {
				tell()
			}
		}
	}()
	return link
}

const ReadingGap = 500 * time.Millisecond
