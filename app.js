(() => {
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const toast = (message) => { const el=$("#toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2200); };
  let xp=read("classroom-xp",0), coins=read("classroom-coins",25), tasks=read("classroom-tasks",[false,false,false]);
  let schedule=read("classroom-schedule",[{name:"Advisory",start:"08:00",end:"08:30"},{name:"Period 1",start:"08:35",end:"09:25"},{name:"Period 2",start:"09:30",end:"10:20"},{name:"Period 3",start:"10:25",end:"11:15"},{name:"Lunch",start:"11:20",end:"11:50"},{name:"Period 4",start:"11:55",end:"12:45"}]);
  let pet=read("classroom-pet",null), links=read("classroom-links",[]), messages=read("classroom-messages",[]);
  const pad=n=>String(n).padStart(2,"0"), minutes=t=>{const [h,m]=t.split(":").map(Number);return h*60+m;}, timeLabel=t=>{const [h,m]=t.split(":").map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});};
  function closeNavigation(){
    $("#sidebar").classList.remove("open");
    document.body.classList.remove("nav-open");
    $("#menuToggle").setAttribute("aria-expanded","false");
  }
  function go(page){
    const target=$("#page-"+page);
    if(!target)return;
    $(".page").forEach(p=>p.classList.toggle("active",p===target));
    $(".nav-item").forEach(b=>{
      const active=b.dataset.page===page;
      b.classList.toggle("active",active);
      if(active)b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    });
    $("#pageName").textContent=page==="pets"?"Pet Kingdom":page[0].toUpperCase()+page.slice(1);
    closeNavigation();
    window.scrollTo({top:0,behavior:"smooth"});
  }
  $("[data-page]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
  $("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));
  $("#menuToggle").addEventListener("click",()=>{
    const open=!$("#sidebar").classList.contains("open");
    $("#sidebar").classList.toggle("open",open);
    document.body.classList.toggle("nav-open",open);
    $("#menuToggle").setAttribute("aria-expanded",String(open));
  });
  document.addEventListener("click",e=>{
    if(innerWidth<=820 && $("#sidebar").classList.contains("open") &&
      !$("#sidebar").contains(e.target) && !$("#menuToggle").contains(e.target))closeNavigation();
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeNavigation();});
  function renderStats(){ $("#xpValue").textContent=xp+" XP";$("#coinValue").textContent=coins;$("#shopCoins").textContent=coins;$("#taskValue").textContent=tasks.filter(Boolean).length+" / 3"; }
  function addXP(n){xp+=n;save("classroom-xp",xp);renderStats();}
  function renderTasks(){ $$("[data-task]").forEach(c=>{c.checked=!!tasks[+c.dataset.task];c.closest(".task").classList.toggle("done",c.checked);c.onchange=()=>{const i=+c.dataset.task;if(c.checked&&!tasks[i])addXP(10);tasks[i]=c.checked;save("classroom-tasks",tasks);renderStats();};});renderStats(); }
  function renderHomeSchedule(){
    const now=new Date(),nowMin=now.getHours()*60+now.getMinutes();
    $("#homeSchedule").innerHTML=schedule.length?schedule.map(s=>{
      const active=nowMin>=minutes(s.start)&&nowMin<minutes(s.end);
      return '<div class="schedule-row"><span class="schedule-time">'+timeLabel(s.start)+' – '+timeLabel(s.end)+'</span><i class="schedule-color"></i><div><b>'+escapeHTML(s.name)+'</b><small>'+(active?"Happening now":"Class period")+'</small></div>'+(active?'<span class="current-tag">NOW</span>':'')+'</div>';
    }).join(""):'<p class="empty-state">No classes yet. Add your periods in Schedule.</p>';
  }
  function renderScheduleEditor(){
    $("#scheduleEditor").innerHTML=schedule.map((s,i)=>
      '<div class="editor-row"><input aria-label="Class name" data-field="name" data-index="'+i+'" value="'+escapeAttr(s.name)+'"><input aria-label="Start time" type="time" data-field="start" data-index="'+i+'" value="'+s.start+'"><input aria-label="End time" type="time" data-field="end" data-index="'+i+'" value="'+s.end+'"><button class="delete-btn" data-delete="'+i+'" aria-label="Delete class">×</button></div>'
    ).join("")||'<p class="empty-state">No classes yet. Add your first class.</p>';
    $$("[data-field]").forEach(inp=>inp.addEventListener("change",()=>{
      const i=+inp.dataset.index;
      schedule[i][inp.dataset.field]=inp.value;
      save("classroom-schedule",schedule);
      renderHomeSchedule();
    }));
    $$("[data-delete]").forEach(b=>b.addEventListener("click",()=>{
      schedule.splice(+b.dataset.delete,1);
      save("classroom-schedule",schedule);
      renderSchedule();
      toast("Class removed.");
    }));
  }
  function renderSchedule(){
    renderHomeSchedule();
    renderScheduleEditor();
  }
  $("#addClass").addEventListener("click",()=>{schedule.push({name:"New class",start:"13:00",end:"13:50"});save("classroom-schedule",schedule);renderSchedule();});
  function tick(){const d=new Date();$("#clock").textContent=d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});$("#todayDate").textContent=d.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"});const m=d.getHours()*60+d.getMinutes();const active=schedule.find(s=>m>=minutes(s.start)&&m<minutes(s.end));const next=schedule.find(s=>minutes(s.start)>m);if(active){$("#classLabel").textContent=active.name;$("#countdown").textContent=pad(Math.floor((minutes(active.end)-m-1)/60))+":"+pad((minutes(active.end)-m-1)%60)+":00";}else if(next){$("#classLabel").textContent="Next: "+next.name;const diff=minutes(next.start)-m;$("#countdown").textContent=pad(Math.floor(diff/60))+":"+pad(diff%60);}else{$("#classLabel").textContent="No upcoming class";$("#countdown").textContent="--:--";}renderHomeSchedule();}
  const opened=Date.now();setInterval(()=>$("#timeInClass").textContent=Math.floor((Date.now()-opened)/60000)+" min",15000);
  function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}const escapeAttr=escapeHTML;
  function renderMessages(){const box=$("#messages");box.innerHTML='<div class="message"><div class="avatar small-avatar">C</div><div><b>Classroom Bot <small>system</small></b><p>Welcome! This is a preview chat running in your browser.</p></div></div>'+messages.map(m=>'<div class="message"><div class="avatar small-avatar">U</div><div><b>You <small>'+escapeHTML(m.time)+'</small></b><p>'+escapeHTML(m.text)+'</p></div></div>').join("");box.scrollTop=box.scrollHeight;}
  $("#chatForm").addEventListener("submit",e=>{e.preventDefault();const input=$("#chatInput"),text=input.value.trim();if(!text)return;messages.push({text,time:new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})});messages=messages.slice(-60);save("classroom-messages",messages);input.value="";renderMessages();});
  let board=Array(9).fill(""),turn="X",finished=false;
  function renderTic(){const b=$("#ticBoard");b.innerHTML=board.map((v,i)=>'<button class="tic-cell" data-cell="'+i+'" '+(v||finished?"disabled":"")+'>'+v+'</button>').join("");$$("[data-cell]").forEach(c=>c.onclick=()=>{const i=+c.dataset.cell;if(board[i]||finished)return;board[i]=turn;const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];const win=wins.some(line=>line.every(n=>board[n]===turn));if(win){finished=true;$("#ticStatus").textContent=turn+" wins!";if(turn==="X")addXP(5);}else if(board.every(Boolean)){finished=true;$("#ticStatus").textContent="It's a draw";}else{turn=turn==="X"?"O":"X";$("#ticStatus").textContent=turn+"'s turn";}renderTic();});}
  $("#ticReset").onclick=()=>{board=Array(9).fill("");turn="X";finished=false;$("#ticStatus").textContent="Your turn";renderTic();};
  let symbols=["🌙","⭐","🍀","🎧","🚀","🪐"],deck=[],picked=[],matched=0,lock=false;
  function newMemory(){deck=[...symbols,...symbols].sort(()=>Math.random()-.5);picked=[];matched=0;lock=false;renderMemory();}
  function renderMemory(){const b=$("#memoryBoard");b.innerHTML=deck.map((v,i)=>'<button class="memory-cell '+(matchedCards.has(i)?"matched":"")+'" data-memory="'+i+'">'+(picked.includes(i)||matchedCards.has(i)?v:"?")+'</button>').join("");$("#memoryStatus").textContent=matched+" / 6 pairs";$$("[data-memory]").forEach(c=>c.onclick=()=>{const i=+c.dataset.memory;if(lock||picked.includes(i)||matchedCards.has(i))return;picked.push(i);renderMemory();if(picked.length===2){lock=true;const [a,bx]=picked;if(deck[a]===deck[bx]){matchedCards.add(a);matchedCards.add(bx);matched++;picked=[];lock=false;renderMemory();if(matched===6){addXP(10);toast("All pairs found! +10 XP");}}else setTimeout(()=>{picked=[];lock=false;renderMemory();},750);}});}
  let matchedCards=new Set();const resetMemory=()=>{matchedCards=new Set();newMemory();};$("#memoryReset").onclick=resetMemory;
  function renderPet(){if(!pet){$("#petName").textContent="No pet yet";$("#petDescription").textContent="Adopt your first companion to get started." ;$("#petLevel").textContent="—";$("#petHappiness").textContent="—";$("#trainPet").disabled=true;}else{$("#petName").textContent=pet.name;$("#petDescription").textContent=pet.description;$("#petLevel").textContent=pet.level;$("#petHappiness").textContent=pet.happiness+"%";$("#trainPet").disabled=false;}renderStats();}
  function adopt(name,emoji,cost,description){if(pet){toast("You already have a companion in this demo.");return;}if(coins<cost){toast("Not enough coins.");return;}coins-=cost;pet={name,emoji,level:1,happiness:75,description};save("classroom-coins",coins);save("classroom-pet",pet);$(".pet-orb").textContent=emoji;renderPet();toast(name+" joined your kingdom!");}
  $("#buyCat").onclick=()=>adopt("Pixel the Cat","🐱",10,"A curious little explorer who loves sunny windows.");$("#buyDog").onclick=()=>adopt("Nova the Dog","🐶",15,"A loyal companion who is always ready for an adventure.");$("#buyFrog").onclick=()=>adopt("Sprout the Frog","🐸",20,"A cheerful pond-hopper with a big personality.");
  $("#trainPet").onclick=()=>{if(!pet||coins<5){toast("You need 5 coins to train.");return;}coins-=5;pet.level++;pet.happiness=Math.min(100,pet.happiness+5);save("classroom-coins",coins);save("classroom-pet",pet);renderPet();$(".pet-orb").textContent=pet.emoji;toast("Training complete!");};
  function renderLinks(){$("#savedLinks").innerHTML=links.length?links.map((l,i)=>'<div class="saved-link"><span>↗</span><b>'+escapeHTML(l.title)+'</b><a href="'+escapeAttr(l.url)+'" target="_blank" rel="noopener noreferrer">Open link ↗</a><button data-remove-link="'+i+'" aria-label="Remove link">×</button></div>').join(""):'<p class="empty-state">No links saved yet.</p>';$$("[data-remove-link]").forEach(b=>b.onclick=()=>{links.splice(+b.dataset.removeLink,1);save("classroom-links",links);renderLinks();});}
  $("#linkForm").addEventListener("submit",e=>{e.preventDefault();const title=$("#linkTitle").value.trim(),url=$("#linkUrl").value.trim();try{const parsed=new URL(url);if(!["http:","https:"].includes(parsed.protocol))throw Error();links.push({title,url:parsed.href});save("classroom-links",links);e.target.reset();renderLinks();}catch{toast("Enter a valid http or https link.");}});
  renderTasks();renderSchedule();renderMessages();renderTic();resetMemory();renderPet();renderLinks();tick();renderStats();setInterval(tick,10000);

  // Calculator and local secret-code demo. This is browser-only, not secure authentication.
  (() => {
    const byId = id => document.getElementById(id);
    const expressionEl = byId("calcExpression"), resultEl = byId("calcResult");
    if (!expressionEl || !resultEl) return;
    let expression = "";
    const render = () => { expressionEl.textContent = expression || "Ready"; };
    const calculate = input => {
      if (!/^[0-9+*/().%\\s-]+$/.test(input)) throw new Error("Invalid expression");
      const tokens = input.match(/(?:\\d+\\.?\\d*|\\.\\d+|[()+*/% -])/g) || [];
      if (tokens.join("").replace(/\\s/g,"") !== input.replace(/\\s/g,"")) throw new Error("Invalid expression");
      let pos=0;
      const parseExpression=()=>{let value=parseTerm();while(tokens[pos]==="+"||tokens[pos]==="-"){const op=tokens[pos++],right=parseTerm();value=op==="+"?value+right:value-right;}return value;};
      const parseTerm=()=>{let value=parseFactor();while(["*","/","%"].includes(tokens[pos])){const op=tokens[pos++],right=parseFactor();if((op==="/"||op==="%")&&right===0)throw new Error("Cannot divide by zero");value=op==="*"?value*right:op==="/"?value/right:value%right;}return value;};
      const parseFactor=()=>{if(tokens[pos]==="+"){pos++;return parseFactor();}if(tokens[pos]==="-"){pos++;return -parseFactor();}if(tokens[pos]==="("){pos++;const v=parseExpression();if(tokens[pos++]!==")")throw new Error("Missing )");return v;}const t=tokens[pos++];if(t===undefined||!/^\\d*\\.?\\d+$/.test(t))throw new Error("Check the expression");return Number(t);};
      if(!tokens.length) return 0;
      const value=parseExpression();if(pos!==tokens.length||!Number.isFinite(value))throw new Error("Check the expression");return value;
    };
    const enter = value => { if(expression.length<48){expression+=value;render();} };
    byId("calculatorKeys").addEventListener("click",e=>{
      const button=e.target.closest("button");if(!button)return;
      if(button.dataset.calc==="clear"){expression="";resultEl.textContent="0";render();return;}
      if(button.dataset.calc==="delete"){expression=expression.slice(0,-1);render();return;}
      if(button.dataset.calc==="equals"){try{const result=calculate(expression);resultEl.textContent=String(Number(result.toPrecision(12)));expression=String(Number(result.toPrecision(12)));render();}catch(err){resultEl.textContent=err.message;}return;}
      if(button.dataset.value)enter(button.dataset.value);
    });
    document.addEventListener("keydown",e=>{
      if(!document.getElementById("page-calculator").classList.contains("active"))return;
      if(/^[0-9()+*/.%]$/.test(e.key))enter(e.key);
      else if(e.key==="-"||e.key==="+")enter(e.key);
      else if(e.key==="Backspace"){expression=expression.slice(0,-1);render();}
      else if(e.key==="Escape"){expression="";resultEl.textContent="0";render();}
      else if(e.key==="Enter"||e.key==="="){try{const result=calculate(expression);resultEl.textContent=String(Number(result.toPrecision(12)));expression=String(Number(result.toPrecision(12)));render();}catch(err){resultEl.textContent=err.message;}}
    });
    const codes=()=>{try{return JSON.parse(localStorage.getItem("classroom-secret-codes"))||["4259"];}catch{return ["4259"];}};
    byId("secretCodeForm").addEventListener("submit",e=>{
      e.preventDefault();
      const input=byId("secretCodeInput"),message=byId("secretCodeMessage"),unlocked=byId("secretUnlocked");
      if(codes().includes(input.value.trim())){message.textContent="";unlocked.hidden=false;input.value="";}
      else{unlocked.hidden=true;message.textContent="That code isn't correct. Try again.";}
    });
  })();
})();