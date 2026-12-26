/* ===== the phone's back gesture =====
   The app is one page, so without help a back swipe leaves it.  Each step deeper (a tab, a page, a board, a sheet, a review) gets one entry in the
   browser history; going back closes the top one, the same way its own back button does.  On Today with nothing open, back leaves the app as usual. */
const seen=q=>{const e=$(q);return !!e&&!e.hidden};
/* boards opened from a page of Practice return to that page */
let asked=0;
const onSub=()=>mode==='lesson'||mode==='drill'||(mode==='line'&&!!X&&!!SUBT[X.back]);
function backDepth(){return ({home:0,ph:1,learn:1,me:1,sub:2,ed:2,bs:onSub()?3:2}[scr]||0)+(seen('#gga')?1+(window.GGA&&GGA.deep&&GGA.deep()?1:0):0)+(seen('#gmp')?1:0)+(seen('#scrim')?1:0)}
function backStep(){const c=q=>{const b=$(q);if(b)b.click();return !!b};
  if(seen('#gga')){if(!c('#gb'))GGA.closeAll()}else if(seen('#gmp')){/* a live match is not left by one stray swipe */
    if(GMP.live&&GMP.live()&&Date.now()-asked>4000){asked=Date.now();GMP.toast('Go back again to leave the game');return}asked=0;GMP.close()}else if(seen('#scrim'))closeSheet();
  else if(scr==='bs')c('#back');else if(scr==='ed')c('#edbk');else if(scr==='sub')show('learn');else if(scr!=='home')show('home')}
if(window.parent===window&&!document.documentElement.classList.contains('tgapp')&&window.history&&history.pushState){
  let at=(history.state&&history.state.gb)||0,wait=0,due=false;
  const put=n=>history.pushState({gb:n},'');
  /* bring the history in line with what is open: add what is missing, take away what was closed by a button */
  const sync=()=>{due=false;if(wait)return;const d=backDepth();while(at<d)put(++at);if(at>d){wait=Date.now();const n=at-d;history.go(-n);setTimeout(()=>{if(wait){wait=0;later()}},700)}};
  const later=()=>{if(!due){due=true;setTimeout(sync,0)}};
  addEventListener('popstate',e=>{const n=(e.state&&e.state.gb)||0,was=at;at=n;if(wait){wait=0;later();return}if(n<was)try{backStep()}catch(x){}later()});
  const M=new MutationObserver(later),A={attributes:true,attributeFilter:['hidden']};for(const q of['#scrim','#home','#ph','#bs','#learn','#me','#ed','#sub'])M.observe($(q),A);
  const over=()=>{for(const q of['#gga','#gmp']){const e=$(q);if(e&&!e.bk){e.bk=1;M.observe(e,{...A,childList:true})}}};over();addEventListener('load',()=>{over();later()});later()}
