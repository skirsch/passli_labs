// The hotel's own pages: the ordinary form, and the stay of a guest who is checked in.
const call=async(path,body={})=>{const response=await fetch('/api/hotel/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),given=await response.json();if(!response.ok)throw Error(given.error);return given;};
const add=(parent,tag,text,name)=>{const part=document.createElement(tag);if(text!==undefined)part.textContent=text;if(name)part.className=name;parent.append(part);return part;};
const form=document.querySelector('#check-in'),place=document.querySelector('#stay');
form?.addEventListener('submit',async event=>{
 event.preventDefault();const button=form.querySelector('button'),problem=form.querySelector('#problem'),body={};button.disabled=true;problem.hidden=true;
 for(const [name,value] of new FormData(form)){const [item,key]=name.split('.');(body[item]??={})[key]=value;}
 try{await call('check-in',body);location.assign('/hotel/checked-in/');}catch(error){problem.textContent=error.message;problem.hidden=false;}
 button.disabled=false;
});
function show(stay,message){
 place.replaceChildren();
 if(!stay?.info){add(place,'h1',message??'You’re not checked in here.');add(place,'a','Check in','button').href='/hotel/check-in/';return;}
 add(place,'h1','Thanks, you’re checked in.');const room=add(place,'div',undefined,'room');add(room,'strong','Room '+stay.room);add(room,'div',stay.stay);add(room,'div','Reservation '+stay.reservation);
 add(place,'h2','Your information');const list=add(place,'dl');for(const {label,value} of stay.info){const row=add(list,'div');add(row,'dt',label);add(row,'dd',value);}
 add(place,'button','Delete my information','plain').addEventListener('click',async()=>{try{await call('delete');show(null,'Your information is deleted.');}catch{show(null);}});
}
if(place){
 // The code in the address works once. It leaves the address before anything else happens.
 const code=location.hash.slice(1);if(code)history.replaceState(null,'',location.pathname);
 try{show(code?await call('arrive',{code}):await call('stay'));}catch(error){show(null,error.message);}
}
