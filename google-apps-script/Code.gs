/**
 * Classroom account service.
 * Run setupAuthTables() once from the Apps Script editor.
 * Deploy as a web app (execute as you; access: Anyone) only after setup.
 * The spreadsheet itself should remain Restricted.
 */
const ACCOUNT_SHEETS = {
  accounts: "ClassroomAccounts",
  pending: "ClassroomPending",
  sessions: "ClassroomSessions",
  resets: "ClassroomResetTokens"
};
const HASH_ITERATIONS = 120000;
const SESSION_DAYS = 7;
const SCHOOL_DOMAIN = "@mfisd.org";

function doGet() {
  return HtmlService.createHtmlOutputFromFile("Bridge")
    .setTitle("Classroom Account Bridge")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function setupAuthTables() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Open Apps Script from the Classpass2 Data spreadsheet.");
  const specs = [
    [ACCOUNT_SHEETS.accounts, ["userId","email","username","passwordSalt","passwordHash","rank","createdAt","verified"]],
    [ACCOUNT_SHEETS.pending, ["email","username","passwordSalt","passwordHash","codeHash","expiresAt","createdAt","attempts"]],
    [ACCOUNT_SHEETS.sessions, ["userId","tokenHash","expiresAt","createdAt"]],
    [ACCOUNT_SHEETS.resets, ["email","codeHash","expiresAt","createdAt","attempts"]]
  ];
  specs.forEach(([name, headers]) => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  });
  return "Account tables are ready.";
}

function api(request) {
  try {
    if (!request || typeof request !== "object") return {ok:false,message:"Invalid request."};
    const action = String(request.action || "");
    if (action === "register") return register_(request);
    if (action === "verify") return verify_(request);
    if (action === "login") return login_(request);
    if (action === "forgot") return forgot_(request);
    if (action === "reset") return reset_(request);
    if (action === "me") return me_(request);
    if (action === "logout") return logout_(request);
    return {ok:false,message:"Unknown account action."};
  } catch (error) {
    console.error("Account service error: " + String(error && error.message || error));
    return {ok:false,message:"The account service had a problem. Please try again."};
  }
}

function register_(r) {
  const email = email_(r.email), username = String(r.username || "").trim();
  const password = String(r.password || "");
  if (!validEmail_(email)) return fail_("Use your @mfisd.org school email.");
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail_("Username must be 3–20 letters, numbers, or underscores.");
  if (!validPassword_(password)) return fail_("Password must be 10–128 characters.");
  rateLimit_("register:" + email, 3, 1800);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const accounts = sheet_(ACCOUNT_SHEETS.accounts), pending = sheet_(ACCOUNT_SHEETS.pending);
    const existing = accounts.getDataRange().getValues().slice(1);
    if (existing.some(row => email_(row[1]) === email || String(row[2]).toLowerCase() === username.toLowerCase())) return fail_("That email or username is already registered.");
    const pendingAll = pending.getDataRange().getValues();
    for (let i = pendingAll.length - 1; i >= 1; i--) {
      const row = pendingAll[i];
      if (Number(row[5]) < Date.now()) pending.deleteRow(i + 1);
    }
    const pendingRows = pending.getDataRange().getValues().slice(1);
    if (pendingRows.some(row => email_(row[0]) === email || String(row[1]).toLowerCase() === username.toLowerCase())) return fail_("A registration is already pending for that email or username. Verify the code or try again later.");
    const salt = Utilities.getUuid() + Utilities.getUuid();
    const passwordHash = hex_(pbkdf2_(password, salt, HASH_ITERATIONS));
    const code = code_();
    pending.appendRow([email,username,salt,passwordHash,sha256_(code),Date.now()+15*60*1000,new Date(),0]);
    MailApp.sendEmail({to:email,subject:"Your Classroom verification code",body:"Your Classroom verification code is: " + code + "\n\nIt expires in 15 minutes. If you did not request this, you can ignore this email."});
    return {ok:true,message:"Check your school email for an 8-digit verification code. It expires in 15 minutes."};
  } finally { lock.releaseLock(); }
}

function verify_(r) {
  const email=email_(r.email), code=String(r.code||"").trim();
  if (!validEmail_(email) || !/^\d{8}$/.test(code)) return fail_("Enter a valid school email and 8-digit code.");
  rateLimit_("verify:" + email, 8, 900);
  const lock=LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const pending=sheet_(ACCOUNT_SHEETS.pending), rows=pending.getDataRange().getValues();
    for(let i=1;i<rows.length;i++){
      const row=rows[i]; if(email_(row[0])!==email) continue;
      if(Number(row[5])<Date.now()) { pending.deleteRow(i+1); return fail_("That code expired. Start registration again."); }
      if(Number(row[7]||0)>=5) { pending.deleteRow(i+1); return fail_("Too many attempts. Start registration again."); }
      if(sha256_(code)!==String(row[4])) { pending.getRange(i+1,8).setValue(Number(row[7]||0)+1); return fail_("That code is not correct."); }
      const accounts=sheet_(ACCOUNT_SHEETS.accounts);
      const accountRows=accounts.getDataRange().getValues().slice(1);
      if(accountRows.some(a=>email_(a[1])===email || String(a[2]).toLowerCase()===String(row[1]).toLowerCase())) { pending.deleteRow(i+1); return fail_("That email or username is already registered."); }
      accounts.appendRow([Utilities.getUuid(),email,row[1],row[2],row[3],"Student",new Date(),true]);
      pending.deleteRow(i+1);
      return {ok:true,message:"Email verified. Your account is ready—sign in."};
    }
    return fail_("No pending registration was found. Start again.");
  } finally {lock.releaseLock();}
}

function login_(r) {
  const username=String(r.username||"").trim(), password=String(r.password||"");
  if(!username || !password) return fail_("Enter your username and password.");
  rateLimit_("login:" + username.toLowerCase(), 10, 900);
  const rows=sheet_(ACCOUNT_SHEETS.accounts).getDataRange().getValues();
  for(let i=1;i<rows.length;i++){
    const row=rows[i]; if(String(row[2]).toLowerCase()!==username.toLowerCase()) continue;
    const candidate=hex_(pbkdf2_(password,String(row[3]),HASH_ITERATIONS));
    if(candidate!==String(row[4]) || row[7]!==true) return fail_("Username or password is incorrect.");
    const token=Utilities.getUuid().replace(/-/g,"")+Utilities.getUuid().replace(/-/g,"");
    sheet_(ACCOUNT_SHEETS.sessions).appendRow([row[0],sha256_(token),Date.now()+SESSION_DAYS*86400000,new Date()]);
    return {ok:true,token:token,user:{username:row[2],rank:row[5]}};
  }
  return fail_("Username or password is incorrect.");
}

function forgot_(r) {
  const email=email_(r.email);
  if(!validEmail_(email)) return fail_("Use your @mfisd.org school email.");
  rateLimit_("forgot:" + email, 3, 1800);
  const rows=sheet_(ACCOUNT_SHEETS.accounts).getDataRange().getValues();
  const found=rows.slice(1).some(row=>email_(row[1])===email && row[7]===true);
  if(found){
    const code=code_(), resets=sheet_(ACCOUNT_SHEETS.resets);
    const old=resets.getDataRange().getValues();
    for(let i=old.length-1;i>=1;i--) if(email_(old[i][0])===email) resets.deleteRow(i+1);
    resets.appendRow([email,sha256_(code),Date.now()+15*60*1000,new Date(),0]);
    MailApp.sendEmail({to:email,subject:"Your Classroom password recovery code",body:"Your password recovery code is: "+code+"\n\nIt expires in 15 minutes. If you did not request this, you can ignore this email."});
  }
  return {ok:true,message:"If a verified account exists for that email, a recovery code has been sent."};
}

function reset_(r) {
  const email=email_(r.email), code=String(r.code||"").trim(), password=String(r.password||"");
  if(!validEmail_(email) || !/^\d{8}$/.test(code) || !validPassword_(password)) return fail_("Check your email, 8-digit code, and new password (10–128 characters).");
  rateLimit_("reset:" + email, 8, 900);
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const resets=sheet_(ACCOUNT_SHEETS.resets), rows=resets.getDataRange().getValues();
    for(let i=1;i<rows.length;i++){
      const row=rows[i];if(email_(row[0])!==email)continue;
      if(Number(row[2])<Date.now()){resets.deleteRow(i+1);return fail_("That code expired. Request a new one.");}
      if(Number(row[4]||0)>=5){resets.deleteRow(i+1);return fail_("Too many attempts. Request a new code.");}
      if(sha256_(code)!==String(row[1])){resets.getRange(i+1,5).setValue(Number(row[4]||0)+1);return fail_("That code is not correct.");}
      const accounts=sheet_(ACCOUNT_SHEETS.accounts), accountRows=accounts.getDataRange().getValues();
      for(let j=1;j<accountRows.length;j++)if(email_(accountRows[j][1])===email){
        const salt=Utilities.getUuid()+Utilities.getUuid();
        accounts.getRange(j+1,4).setValue(salt);
        accounts.getRange(j+1,5).setValue(hex_(pbkdf2_(password,salt,HASH_ITERATIONS)));
        break;
      }
      resets.deleteRow(i+1);
      revokeSessions_(email);
      return {ok:true,message:"Password updated. Sign in with your new password."};
    }
    return fail_("No active recovery code was found. Request a new one.");
  }finally{lock.releaseLock();}
}

function me_(r) {
  const session=session_(r.token);
  if(!session) return fail_("Your session expired. Please sign in again.");
  return {ok:true,user:{username:session.username,rank:session.rank}};
}
function logout_(r) {
  const tokenHash=sha256_(String(r.token||"")), sessions=sheet_(ACCOUNT_SHEETS.sessions), rows=sessions.getDataRange().getValues();
  for(let i=rows.length-1;i>=1;i--)if(String(rows[i][1])===tokenHash)sessions.deleteRow(i+1);
  return {ok:true};
}
function session_(token) {
  if(!token || String(token).length<40)return null;
  const hash=sha256_(String(token)), rows=sheet_(ACCOUNT_SHEETS.sessions).getDataRange().getValues();
  for(let i=1;i<rows.length;i++){
    const row=rows[i];if(String(row[1])!==hash)continue;
    if(Number(row[2])<Date.now())return null;
    const accounts=sheet_(ACCOUNT_SHEETS.accounts).getDataRange().getValues();
    for(let j=1;j<accounts.length;j++)if(String(accounts[j][0])===String(row[0]))return {username:accounts[j][2],rank:accounts[j][5]};
  }
  return null;
}
function revokeSessions_(email) {
  const accounts=sheet_(ACCOUNT_SHEETS.accounts).getDataRange().getValues(), ids=accounts.slice(1).filter(r=>email_(r[1])===email).map(r=>String(r[0]));
  const sessions=sheet_(ACCOUNT_SHEETS.sessions), rows=sessions.getDataRange().getValues();
  for(let i=rows.length-1;i>=1;i--)if(ids.indexOf(String(rows[i][0]))>=0)sessions.deleteRow(i+1);
}
function sheet_(name) {
  const ss=SpreadsheetApp.getActiveSpreadsheet(), sh=ss&&ss.getSheetByName(name);
  if(!sh)throw new Error("Run setupAuthTables() before using accounts.");
  return sh;
}
function rateLimit_(key, limit, seconds) {
  const cache=CacheService.getScriptCache(), cacheKey="rl:"+key, count=Number(cache.get(cacheKey)||0);
  if(count>=limit)throw new Error("Too many attempts. Please wait and try again.");
  cache.put(cacheKey,String(count+1),seconds);
}
function email_(value){return String(value||"").trim().toLowerCase();}
function validEmail_(email){return /^[a-z0-9._%+-]+@mfisd\.org$/.test(email);}
function validPassword_(password){return password.length>=10&&password.length<=128;}
function fail_(message){return {ok:false,message:message};}
function code_(){const hex=Utilities.getUuid().replace(/-/g,"").slice(0,7);return String(parseInt(hex,16)%100000000).padStart(8,"0");}
function sha256_(value){return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8));}
function hex_(bytes){return bytes.map(b=>(b&255).toString(16).padStart(2,"0")).join("");}
function pbkdf2_(password,salt,iterations){
  const key=Utilities.newBlob(password).getBytes(), saltBytes=Utilities.newBlob(salt).getBytes();
  let u=Utilities.computeHmacSha256Signature(saltBytes.concat([0,0,0,1]),key), t=u.slice();
  for(let i=1;i<iterations;i++){
    u=Utilities.computeHmacSha256Signature(u,key);
    for(let j=0;j<t.length;j++){const v=(t[j]&255)^(u[j]&255);t[j]=v>127?v-256:v;}
  }
  return t;
}