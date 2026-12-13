// Page styles. The choice is kept in this browser only, as a single word.
// Adding #style=glass (or night, plain, banknote) to the address overrides it.
const pageStyles={banknote:'#092b25',glass:'#0b2a26',night:'#050807',plain:'#f2f3f5'};
function setStyle(name,keep){
 if(!Object.hasOwn(pageStyles,name))name='banknote';
 const root=document.documentElement;
 if(name==='banknote')delete root.dataset.style;else root.dataset.style=name;
 document.querySelector('meta[name="theme-color"]').content=pageStyles[name];
 for(const button of document.querySelectorAll('.styles button'))
  button.setAttribute('aria-pressed',String(button.value===name));
 if(keep)try{localStorage.setItem('bill-scanner-style',name)}catch{}
 document.dispatchEvent(new Event('stylechange'));
}
for(const button of document.querySelectorAll('.styles button'))button.onclick=()=>setStyle(button.value,true);
setStyle(document.documentElement.dataset.style||'banknote');
