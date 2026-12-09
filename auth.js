(() => {
  const $ = (s, root=document) => root.querySelector(s);
  const screen = $("#authScreen");
  const app = $(".app-shell");
  const frame = $("#authBridge");
  const status = $("#authStatus");
  const forms = ["login","register","verify","forgot","reset"];
  let frameReady = false;
  let resolveBridgeReady;
  const bridgeReady = new Promise(resolve => { resolveBridgeReady = resolve; });
  let pending = new Map();

  const endpoint = String(window.CLASSROOM_AUTH_URL || "").trim();
  if (endpoint) frame.src = endpoint;

  window.addEventListener("message", event => {
    if (event.source !== frame.contentWindow || !event.data) return;
    if (event.data.kind === "classroom-auth-ready") {
      frameReady = true;
      resolveBridgeReady();
      return;
    }
    if (event.data.kind !== "classroom-auth-result") return;
    const item = pending.get(event.data.id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(event.data.id);
    item.resolve(event.data.result);
  });

  function request(action, data={}) {
    return new Promise(async (resolve, reject) => {
      if (!endpoint) {
        reject(new Error("Account service is not connected yet. Finish the Apps Script setup first."));
        return;
      }
      if (!frameReady) {
        let readyTimer;
        try {
          await Promise.race([
            bridgeReady,
            new Promise((_, reject) => {
              readyTimer = setTimeout(() => reject(new Error("The account bridge did not finish loading. Check the Apps Script deployment and try again.")), 15000);
            })
          ]);
        } finally {
          clearTimeout(readyTimer);
        }
      }
      const id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
      const timer = setTimeout(() => { pending.delete(id); reject(new Error("The account service did not respond. Please try again.")); }, 25000);
      pending.set(id, {resolve, timer});
      frame.contentWindow.postMessage({kind:"classroom-auth-request", id, payload:{action, ...data}}, "*");
    });
  }

  function show(view, message="") {
    forms.forEach(name => { const form=$("#"+name+"Form"); if(form) form.hidden = name !== view; });
    const titles = {login:"Welcome back.",register:"Create your account.",verify:"Verify your email.",forgot:"Recover your account.",reset:"Choose a new password."};
    const subtitles = {login:"Sign in with your school account to continue.",register:"Use your @mfisd.org email address.",verify:"Enter the code sent to your school inbox.",forgot:"We’ll send a recovery code if the account exists.",reset:"Enter the recovery code and choose a new password."};
    $("#authTitle").textContent = titles[view] || "Welcome back.";
    $("#authSubtitle").textContent = subtitles[view] || "";
    status.textContent = message;
    status.className = "auth-status";
  }
  function setStatus(message, success=false) {
    status.textContent = message;
    status.className = "auth-status" + (success ? " success" : "");
  }
  function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
  function busy(form, yes) { const button=form.querySelector('button[type="submit"]'); if(button){button.disabled=yes;button.textContent=yes?"Please wait…":button.dataset.label;} }
  document.querySelectorAll("[data-auth-view]").forEach(button => button.addEventListener("click", () => show(button.dataset.authView)));
  document.querySelectorAll(".auth-form").forEach(form => { const button=form.querySelector('button[type="submit"]'); if(button) button.dataset.label=button.textContent; });

  $("#registerForm").addEventListener("submit", async event => {
    event.preventDefault(); const form=event.currentTarget, data=formData(form);
    if(data.password !== data.confirmPassword) return setStatus("Those passwords do not match.");
    if(!/^[A-Za-z0-9_]{3,20}$/.test(data.username)) return setStatus("Username must be 3–20 letters, numbers, or underscores.");
    if(!/^[^@\s]+@mfisd\.org$/i.test(data.email)) return setStatus("Please use your @mfisd.org school email.");
    busy(form,true);
    try { const result=await request("register",{email:data.email,username:data.username,password:data.password}); if(!result.ok) throw new Error(result.message); $("#verifyForm [name=email]").value=data.email; show("verify",result.message||"Check your school email for the verification code."); }
    catch(error){setStatus(error.message);} finally{busy(form,false);}
  });
  $("#verifyForm").addEventListener("submit", async event => {
    event.preventDefault(); const form=event.currentTarget; busy(form,true);
    try { const result=await request("verify",formData(form)); if(!result.ok) throw new Error(result.message); show("login",result.message||"Email verified. You can now sign in."); }
    catch(error){setStatus(error.message);} finally{busy(form,false);}
  });
  $("#loginForm").addEventListener("submit", async event => {
    event.preventDefault(); const form=event.currentTarget; busy(form,true);
    try { const result=await request("login",formData(form)); if(!result.ok) throw new Error(result.message); sessionStorage.setItem("classroom-session",result.token); sessionStorage.setItem("classroom-user",JSON.stringify(result.user)); enterApp(result.user); }
    catch(error){setStatus(error.message);} finally{busy(form,false);}
  });
  $("#forgotForm").addEventListener("submit", async event => {
    event.preventDefault(); const form=event.currentTarget; busy(form,true);
    try { const result=await request("forgot",formData(form)); if(!result.ok) throw new Error(result.message); $("#resetForm [name=email]").value=formData(form).email; show("reset",result.message||"If the account exists, a recovery code has been sent."); }
    catch(error){setStatus(error.message);} finally{busy(form,false);}
  });
  $("#resetForm").addEventListener("submit", async event => {
    event.preventDefault(); const form=event.currentTarget; busy(form,true);
    try { const result=await request("reset",formData(form)); if(!result.ok) throw new Error(result.message); show("login","Password updated. Sign in with your new password."); }
    catch(error){setStatus(error.message);} finally{busy(form,false);}
  });

  function enterApp(user) {
    screen.hidden=true; app.hidden=false;
    const label=user && user.username ? user.username : "Student";
    document.querySelectorAll(".profile-mini b").forEach(el=>el.textContent=label);
    document.querySelectorAll(".avatar").forEach(el=>{if(el.textContent.trim()==="U")el.textContent=label.slice(0,1).toUpperCase();});
    const profile=document.querySelector(".profile-mini small"); if(profile) profile.textContent="Level 1 · "+(user.rank||"Student");
    const accountButton=$("#accountButton"); if(accountButton) accountButton.title="Sign out · "+label;
  }
  const savedToken=sessionStorage.getItem("classroom-session");
  if(savedToken) {
    request("me",{token:savedToken}).then(result=>{if(result.ok) enterApp(result.user); else {sessionStorage.removeItem("classroom-session");sessionStorage.removeItem("classroom-user");show("login","Please sign in again.");}}).catch(()=>show("login"));
  } else show("login");
  const accountButton=$("#accountButton");
  if(accountButton) accountButton.addEventListener("click", async ()=>{const token=sessionStorage.getItem("classroom-session");if(token){try{await request("logout",{token});}catch{}}sessionStorage.removeItem("classroom-session");sessionStorage.removeItem("classroom-user");app.hidden=true;screen.hidden=false;show("login","You have signed out.");});
})();