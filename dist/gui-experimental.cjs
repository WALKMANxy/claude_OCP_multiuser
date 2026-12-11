"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),i=require("solid-js"),Ce=require("@opencode/plugin/gui"),Nn=require("@opencode/plugin/rpc"),H={anyOf:[{type:"string"},{type:"null"}]},$n={anyOf:[{type:"number"},{type:"null"}]},sn={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:$n,resetLabel:H},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},Sn={type:"string",enum:["auto","accept-edits","default","plan"]},Un={type:"string",enum:["default","discovered","config","custom"]},Wn={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},Je={type:"object",properties:{status:Wn,accountEmail:H,subscriptionType:H,credentialExpiresAt:H,checkedAt:$n,message:H},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Qe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Un,removable:{type:"boolean"},auth:Je},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Hn={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Qn={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Gn={type:"object",properties:{profileId:{type:"string"},status:Qn,auth:Je,authUrl:H,commandHint:H,message:H},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Rt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Kn={type:"object",properties:{id:{type:"string"},kind:{type:"string",enum:["subagent","task"]},label:{type:"string"},description:{type:"string"},startedAt:{type:"number"},tools:{type:"number"},lastAction:{type:"string"},background:{type:"boolean"},stoppable:{type:"boolean"}},required:["id","kind","label","startedAt","tools"],additionalProperties:!1},ln={type:"array",items:Kn},cn={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},Ge={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:Sn,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:H,autoCompactWindow:{type:"number"},lastError:H},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},Vn={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Yn={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Jn={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:Vn},activity:{type:"array",items:Yn},credentialExpiresAt:H,error:H},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Xn=Nn.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Qe}},required:["profiles"],additionalProperties:!1}},getState:{input:Rt,output:Ge},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:Sn},required:["sessionID","profileId","mode"],additionalProperties:!1},output:Ge},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Ge},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Ge},resetSession:{input:Rt,output:Ge},stopBackgroundTask:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},taskId:{type:"string"}},required:["sessionID","profileId","taskId"],additionalProperties:!1},output:{type:"object",properties:{stopped:{type:"boolean"}},required:["stopped"],additionalProperties:!1}},getActivity:{input:Rt,output:{type:"object",properties:{items:ln},required:["items"],additionalProperties:!1}},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:cn},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:cn},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Jn},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[sn,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Qe,profiles:{type:"array",items:Qe},auth:Je},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Qe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:Je},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Gn},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Qe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Hn,authUrl:H,commandHint:H,message:H},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:Je},required:["profileId","auth"],additionalProperties:!1}},activityChanged:{schema:{type:"object",properties:{profileId:{type:"string"},sessionID:{type:"string"},items:ln},required:["profileId","sessionID","items"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:sn},required:["profileId"],additionalProperties:!1}}}});var Zn=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),er=e.template("<div class=clm-loading-row><span>Loading settings..."),tr=e.template("<div class=clm-loading-row><span>Couldn't load the settings: "),Bt=e.template("<div class=clm-switch-group>"),nr=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),rr=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),ir=e.template("<div role=group class=clm-mode-grid>"),ar=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat."),or=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),dn=e.template("<span class=clm-check-icon aria-hidden=true>"),un=e.template("<button type=button class=clm-seg-btn><span>"),Tt=e.template("<p class=clm-auth-sub>"),Ke=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),sr=e.template("<div class=clm-code-row>"),Ve=e.template("<div class=clm-auth-actions>"),lr=e.template("<div class=clm-auth-box>"),cr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),dr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),ur=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),pt=e.template("<div class=clm-dlg-footer>"),pn=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),mn=e.template("<div class=clm-dlg>"),pr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),mr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),gr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),fr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),hr=e.template("<p class=clm-field-error>"),vr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),br=e.template('<p class="clm-field-hint clm-mono">'),yr=e.template("<div class=clm-profile-list>"),wr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),Cr=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),gn=e.template("<p class=clm-field-hint>"),$r=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),fn=e.template("<span class=clm-chip>"),Sr=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: on in this chat'),kr=e.template("<div class=clm-activity-list>"),xr=e.template('<div class=clm-sec><button type=button class="clm-sec-head clm-sec-toggle"><span class=clm-sec-title><span class=clm-caret aria-hidden=true>▸</span> Running now</span><span class=clm-sec-title>'),_r=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Pr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Ir=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Dr=e.template("<button type=button class=clm-usage-refresh>Stop"),Mr=e.template("<div class=clm-activity-row><div class=clm-activity-top><span class=clm-activity-label></span><span class=clm-activity-stats>"),Ar=e.template('<span class="clm-activity-action clm-mono">'),hn=e.template("<p class=clm-hint>"),qr=e.template("<div class=clm-usage-footer>"),zr=e.template("<span class=clm-usage-reset>"),Lr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Er=e.template("<span>");const Ye=1e4,jr=4e5,Rr=10080*60*1e3,Br=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Tr=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),vn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},mt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],ft=(n,h,C)=>`${n} ${n===1?h:C}`;function Or(n){const h=n.filter(m=>m.kind==="task").length,C=n.length-h;return[C?ft(C,"agent","agents"):"",h?ft(h,"task","tasks"):""].filter(Boolean).join(" · ")}function Fr(n){const h=n.filter(m=>m.kind==="task").length,C=n.length-h;return C?ft(C,"agent","agents"):h?ft(h,"task","tasks"):""}function Nr(n){const h=Math.max(0,Math.floor(n/1e3));if(h<60)return`${h}s`;const C=Math.floor(h/60);return C<60?`${C}m ${h%60}s`:`${Math.floor(C/60)}h ${C%60}m`}function U(n){if(n instanceof Error)return n.message;if(typeof n=="string")return n;if(n&&typeof n=="object"){const h=n.message;if(typeof h=="string"&&h.trim().length>0)return h}try{const h=JSON.stringify(n);return h===void 0?String(n):h}catch{return String(n)}}function Ur(n){return!!(n&&n.startsWith("claude")&&n!=="claude-agent")}function Wr(n){const h=/^claude(\d+)$/.exec(n);return h?`Claude ${h[1]}`:n==="claude"?"Claude":n}function bn(n){const C=n.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(C.length===0)return"";let m;return C[0]==="claude"?C.length===1?m="claude":C.length===2&&/^\d+$/.test(C[1])?m=`claude${C[1]}`:m=C.join("-"):C[0].startsWith("claude")?m=C.join("-"):m=`claude-${C.join("-")}`,m.slice(0,48).replace(/-+$/,"")}function yn(n,h,C){const m=n.trim();return m?m==="claude"||m==="claude-agent"?`ID "${m}" is reserved so the built-in Claude Agent remains untouched.`:h.some(L=>L.id===m)?`A Claude profile with ID "${m}" already exists.`:Tr.has(m)||C.has(m)?`ID "${m}" conflicts with a built-in OpenCode provider.`:m.length<2||m.length>48?"Profile ID must be between 2 and 48 characters.":Br.test(m)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function wn(n,h,C){const m=n.trim()||"claude-custom",L=m.startsWith("claude")?`.${m}`:`.claude-${m}`;for(const re of h){const Q=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(re.configDir);if(Q&&Q[1])return`${Q[1]}${Q[2]}${L}`}return C==="windows"?`~\\${L}`:`~/${L}`}function Cn(n){const h=typeof n=="number"&&Number.isFinite(n)&&n>0?n:jr;return h>=1e3?`${Math.round(h/1e3)}k`:String(h)}function Hr(n){const h=n.trim().replace(/^resets\s+/i,"");if(!h)return"";let C="";try{C=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(C){const m=` (${C})`;if(h.toLowerCase().endsWith(m.toLowerCase()))return h.slice(0,-m.length).trim()}return h}function gt(n){const h=Hr(n);return h?`resets ${h}`:""}const Xe=5;function Qr(n){const h='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(n<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${h}</svg>`;if(n>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${h}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const C=2.375,m=2*Math.PI*C,L=(n/100*m).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${h}<circle cx="8" cy="8" r="${C}" fill="none" stroke="currentColor" stroke-width="${2*C}" stroke-dasharray="${L} ${m.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const Gr=Object.fromEntries(Array.from({length:100/Xe+1},(n,h)=>[`quota${h*Xe}`,Qr(h*Xe)])),Kr={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function Vr(n){return n>=90?"low":n>=75?"warn":"ok"}function kn(n){const h=n.requests.toLocaleString("en-US"),C=n.sessions.toLocaleString("en-US"),m=n.sessions===1?"session":"sessions";return`${n.window}: ${h} req · ${C} ${m}`}function Yr(n,h){if(!n)return null;const C=Date.parse(n);if(!Number.isFinite(C))return null;const m=C-h;if(m>Rr)return null;if(m<=0)return"Claude credentials expired. Sign in again to continue.";const L=Math.max(1,Math.ceil(m/6e4)),re=Math.floor(L/1440),Q=Math.ceil(L/60),ge=re>=1?`${re} ${re===1?"day":"days"}`:Q>=1?`${Q} ${Q===1?"hour":"hours"}`:`${L}m`,Ae=new Date(C).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${ge} (${Ae}).`}function Jr(n){if(n.error)return n.error;const h=n.buckets.map(C=>{const m=Math.max(0,Math.min(100,Math.round(C.remainingPercent))),L=gt(C.resetLabel);return`${C.label}: ${m}% left${L?` · ${L}`:""}`});return n.activity.length>0&&h.push(n.activity.map(kn).join(" · ")),h.length>0?h.join(`
`):"No quota data available."}function Xr(n){switch(n){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function Zr(n){switch(n){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function ei(n){return n==="starting"||n==="awaiting_browser"||n==="awaiting_code"||n==="verifying"}function Ot(n){switch(n){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const ti=`
.clm-pop {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px 4px 4px;
  box-sizing: border-box;
  color: var(--v2-text-text-base, #fafafa);
  font-family: var(--v2-font-family-sans, ui-sans-serif, system-ui, -apple-system, sans-serif);
  font-size: 13px;
  line-height: 18px;
  letter-spacing: -0.04px;
  font-variant-numeric: tabular-nums;
}

.clm-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-status-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.clm-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--v2-text-text-faint, #777777);
}
.clm-dot[data-state="connected"] { background: var(--v2-state-fg-success, #4ade80); }
.clm-dot[data-state="busy"] {
  background: var(--v2-state-fg-info, #60a5fa);
  animation: clm-pulse 1.5s ease-in-out infinite;
}
.clm-dot[data-state="warning"] { background: var(--v2-state-fg-warning, #f59e0b); }
.clm-dot[data-state="error"] { background: var(--v2-state-fg-danger, #f87171); }

@keyframes clm-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.42; }
}
:root[data-motion="reduce"] .clm-dot[data-state="busy"] { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .clm-dot[data-state="busy"] { animation: none; }
}

.clm-status-text {
  font-size: 12.5px;
  font-weight: 530;
  color: var(--v2-text-text-base, #fafafa);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clm-meta-chips {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.clm-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  color: var(--v2-text-text-muted, #aeaeae);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}

.clm-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 530;
  line-height: 16px;
  white-space: nowrap;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  color: var(--v2-text-text-muted, #aeaeae);
}
.clm-badge[data-tone="ok"] {
  border-color: var(--v2-state-border-success, rgba(74, 222, 128, 0.3));
  background: var(--v2-state-bg-success, rgba(20, 83, 45, 0.35));
  color: var(--v2-state-fg-success, #86efac);
}
.clm-badge[data-tone="warn"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.35));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-badge[data-tone="bad"] {
  border-color: var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.35));
  color: var(--v2-state-fg-danger, #fca5a5);
}

.clm-alert {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  font-size: 12px;
  line-height: 16px;
  word-break: break-word;
  border: 0.5px solid var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.35));
  color: var(--v2-state-fg-danger, #fca5a5);
}
.clm-alert[data-tone="warning"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.35));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-alert-icon {
  flex-shrink: 0;
  margin-top: 1px;
}
.clm-alert-body {
  min-width: 0;
  flex: 1;
}
.clm-alert-clamp {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.clm-auth-box {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 9px;
  border-radius: 7px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.12));
  background: var(--v2-background-bg-base, #161616);
  color: var(--v2-text-text-base, #fafafa);
  font-size: 12px;
  line-height: 16px;
}
.clm-auth-box[data-tone="warning"] {
  border-color: var(--v2-state-border-warning, rgba(245, 158, 11, 0.35));
  background: var(--v2-state-bg-warning, rgba(120, 53, 15, 0.28));
  color: var(--v2-state-fg-warning, #fcd34d);
}
.clm-auth-box[data-tone="danger"] {
  border-color: var(--v2-state-border-danger, rgba(248, 113, 113, 0.3));
  background: var(--v2-state-bg-danger, rgba(127, 29, 29, 0.28));
  color: var(--v2-state-fg-danger, #fca5a5);
}
.clm-auth-box[data-tone="info"] {
  border-color: var(--v2-state-border-info, rgba(96, 165, 250, 0.3));
  background: var(--v2-state-bg-info, rgba(30, 58, 138, 0.25));
}

.clm-auth-head {
  display: flex;
  align-items: flex-start;
  gap: 7px;
}
.clm-auth-msg {
  min-width: 0;
  flex: 1;
  word-break: break-word;
}
.clm-auth-sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #b5b5b5);
}
.clm-auth-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.clm-code-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.clm-code-input {
  flex: 1;
  min-width: 0;
}
.clm-cmd-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 6px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
}
.clm-cmd-text {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-base, #fafafa);
  word-break: break-all;
  min-width: 0;
  flex: 1;
  user-select: all;
}

.clm-sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.clm-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.clm-sec-toggle {
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
  text-align: left;
}

.clm-sec-toggle:hover .clm-sec-title {
  color: var(--v2-text-text-weak, #a3a3a3);
}

.clm-caret {
  display: inline-block;
  transition: transform 0.12s ease;
}

.clm-caret[data-open="true"] {
  transform: rotate(90deg);
}

.clm-sec-title {
  font-size: 11px;
  font-weight: 530;
  line-height: 15px;
  color: var(--v2-text-text-faint, #888888);
  user-select: none;
}

.clm-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.clm-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-block-size: 30px;
  padding: 5px 9px;
  border-radius: 6px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  background: var(--v2-background-bg-base, #161616);
  color: var(--v2-text-text-muted, #aeaeae);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 480;
  line-height: 16px;
  text-align: left;
  cursor: pointer;
  transition: background-color 100ms ease, border-color 100ms ease, color 100ms ease;
}
.clm-seg-btn:hover:not(:disabled, [aria-pressed="true"]) {
  background: var(--v2-overlay-simple-overlay-hover, rgba(255, 255, 255, 0.06));
  color: var(--v2-text-text-base, #fafafa);
}
.clm-seg-btn[aria-pressed="true"] {
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  border-color: var(--v2-border-border-strong, rgba(255, 255, 255, 0.2));
  color: var(--v2-text-text-base, #fafafa);
  font-weight: 540;
}
.clm-seg-btn[aria-pressed="true"] .clm-check-icon {
  color: var(--v2-state-fg-success, #4ade80);
}
.clm-seg-btn:focus-visible {
  outline: 2px solid var(--v2-border-border-focus, #3b82f6);
  outline-offset: 1px;
}
.clm-seg-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.clm-activity-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.clm-activity-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.clm-activity-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
}

.clm-activity-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clm-activity-stats {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  color: var(--v2-text-text-muted, #9a9a9a);
  font-size: 11.5px;
}

.clm-activity-action {
  padding-left: 22px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-muted, #9a9a9a);
}

.clm-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
}

.clm-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  padding-top: 8px;
  border-top: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-actions-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.clm-action-btn {
  width: 100%;
  min-width: 0;
  justify-content: center;
}

.clm-usage-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 9px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-usage-refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  background: transparent;
  color: var(--v2-text-text-muted, #aeaeae);
  font-family: inherit;
  font-size: 11px;
  line-height: 15px;
  cursor: pointer;
}
.clm-usage-refresh:hover:not(:disabled) {
  background: var(--v2-overlay-simple-overlay-hover, rgba(255, 255, 255, 0.06));
  color: var(--v2-text-text-base, #fafafa);
}
.clm-usage-refresh:focus-visible {
  outline: 2px solid var(--v2-border-border-focus, #3b82f6);
  outline-offset: 1px;
}
.clm-usage-refresh:disabled {
  opacity: 0.6;
  cursor: default;
}

.clm-usage-bucket {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.clm-usage-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
  font-size: 11.5px;
  line-height: 15px;
}

.clm-usage-label {
  color: var(--v2-text-text-muted, #aeaeae);
  min-width: 0;
}
.clm-usage-pct {
  font-weight: 560;
  color: var(--v2-text-text-base, #fafafa);
  margin-left: 5px;
  white-space: nowrap;
}
.clm-usage-reset {
  font-size: 11px;
  color: var(--v2-text-text-faint, #888888);
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clm-usage-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--v2-background-bg-layer-02, #2e2e2e);
  overflow: hidden;
}

.clm-usage-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 160ms ease;
}
.clm-usage-fill[data-tone="ok"] { background: var(--v2-state-fg-success, #4ade80); }
.clm-usage-fill[data-tone="warn"] { background: var(--v2-state-fg-warning, #f59e0b); }
.clm-usage-fill[data-tone="low"] { background: var(--v2-state-fg-danger, #f87171); }

.clm-usage-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 10px;
  padding-top: 6px;
  border-top: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
  font-size: 11px;
  line-height: 15px;
  color: var(--v2-text-text-faint, #888888);
}

.clm-dlg {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--v2-text-text-base, #fafafa);
  font-family: var(--v2-font-family-sans, ui-sans-serif, system-ui, -apple-system, sans-serif);
  font-size: 13px;
  line-height: 18px;
}

.clm-dlg-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
}

.clm-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.clm-field-label {
  font-size: 12px;
  font-weight: 540;
  color: var(--v2-text-text-base, #fafafa);
}

.clm-field-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.clm-field-grow {
  flex: 1;
  min-width: 0;
}

.clm-field-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
  word-break: break-word;
}

.clm-field-error {
  margin: 0;
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-state-fg-danger, #fca5a5);
}

.clm-mono {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
}

.clm-switch-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 7px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.08));
}

.clm-profile-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.clm-profile-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 11px;
  border-radius: 8px;
  background: var(--v2-background-bg-base, #161616);
  border: 0.5px solid var(--v2-border-border-muted, rgba(255, 255, 255, 0.1));
}
.clm-profile-card[data-active="true"] {
  border-color: var(--v2-border-border-strong, rgba(255, 255, 255, 0.24));
}

.clm-profile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.clm-profile-ident {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.clm-profile-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.clm-profile-name {
  font-size: 13px;
  font-weight: 560;
  color: var(--v2-text-text-base, #fafafa);
}

.clm-profile-dir-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.clm-profile-dir {
  font-family: var(--v2-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11.5px;
  line-height: 15px;
  color: var(--v2-text-text-muted, #9a9a9a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.clm-profile-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex-shrink: 0;
}

.clm-loading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 4px;
  color: var(--v2-text-text-muted, #aeaeae);
}
`,ni=Ce.Plugin.define({icons:Gr,setup(n){n.add(Ce.Style,ti);const h=i.getOwner(),C=(t,r)=>i.runWithOwner(h,()=>n.dialogs.open(t,r)),m=()=>n.client.rpc(Xn),[L,re]=i.createSignal(void 0);let Q=null,ge=0,Ae=0;const $e=new Map,Se=new Set,qe=new Set,ze=new Map,Ze=new Map,et=new Map,tt=new Map,fe=new Map,ht=new Map,vt=new Map,nt=new Set,oe=new Map,rt=new Map,bt=new Map,Le=new Set,ke=new Set,he=new Map,it=new Map,ve=new Map,pe=new Map,Y=(t,r)=>`${t}\0${r}`,Ee=t=>{const r=(Ze.get(t)??0)+1;return Ze.set(t,r),r},yt=(t,r)=>{const s=Y(t,r);let a=$e.get(s);return a||(a=i.createSignal(void 0),$e.set(s,a)),a},wt=t=>{let r=vt.get(t);return r||(r=i.createSignal(void 0),vt.set(t,r)),r},Ft=new Map,at=new Set,Ct=new Map,Nt=t=>{const r=(Ct.get(t)??0)+1;return Ct.set(t,r),r},ot=(t,r)=>{const s=Y(t,r);let a=Ft.get(s);return a||(a=i.createSignal([]),Ft.set(s,a)),a},Ut=(t,r,s,a=!1)=>{const o=Y(t,r);if(!t||!a&&at.has(o))return;at.add(o);const u=Nt(o);m().getActivity({sessionID:t,profileId:r},O(s)).then(p=>{!n.signal.aborted&&Ct.get(o)===u&&ot(t,r)[1](p.items)}).catch(()=>{at.delete(o)})},$t=t=>{let r=fe.get(t);return r||(r=i.createSignal(void 0),fe.set(t,r)),r},Wt=t=>{let r=ht.get(t);return r||(r=i.createSignal(!1),ht.set(t,r)),r},je=t=>{let r=rt.get(t);return r||(r=i.createSignal(void 0),rt.set(t,r)),r},St=t=>{let r=bt.get(t);return r||(r=i.createSignal(!1),bt.set(t,r)),r},J=t=>{let r=it.get(t);return r||(r=i.createSignal(void 0),it.set(t,r)),r},Re=(t,r)=>{const[,s]=je(t);Le.add(t),he.delete(t),s(r)},st=t=>{for(const r of t)r.auth&&Re(r.id,r.auth)},Ht=t=>{Le.delete(t),he.delete(t),rt.get(t)?.[1](void 0),it.get(t)?.[1](void 0),fe.get(t)?.[1](void 0),vt.get(t)?.[1](void 0),nt.delete(t),pe.get(t)?.dismiss(),pe.delete(t);const r=`\0${t}`;for(const s of Se)s.endsWith(r)&&Se.delete(s);for(const s of $e.keys())s.endsWith(r)&&$e.get(s)?.[1](void 0)},O=t=>({...t?{location:{directory:t}}:{},signal:n.signal}),se=()=>{const t=n.sessions.current();if(!t)return;const r=t.directory??t.location?.directory;return{sessionID:t.id,directory:r}},kt=()=>{const t=new Set,r=[],s=n.sessions.current()?.server;s&&(t.add(s.id),r.push(s));for(const a of n.servers.list()){if(t.has(a))continue;const o=n.servers.get(a);o?.builtin&&(t.add(a),r.push(o))}if(r.length===0)for(const a of n.servers.list()){const o=n.servers.get(a);if(o){r.push(o);break}}return r},lt=async t=>{const r=kt(),s=n.sessions.current()?.location,a=[];t&&a.push({directory:t}),s&&s.directory!==t&&a.push(s),a.length===0&&a.push(void 0),await Promise.all(r.flatMap(o=>a.map(async u=>{try{o.data.location.provider.invalidate(u),o.data.location.model.invalidate(u),await Promise.all([o.data.location.provider.sync(u),o.data.location.model.sync(u)])}catch{}})))},be=(t,r=!1)=>{const s=i.untrack(L);if(!r&&s!==void 0)return Promise.resolve(s);if(n.signal.aborted)return Promise.resolve(void 0);if(!r&&Q)return Q;if(!r&&ge>0&&Date.now()-ge<Ye)return Promise.resolve(void 0);const a=++Ae,o=m().listProfiles({},O(t)).then(u=>n.signal.aborted||a!==Ae?i.untrack(L):(ge=0,re(u.profiles),st(u.profiles),u.profiles)).catch(()=>{a===Ae&&(ge=Date.now())}).finally(()=>{Q===o&&(Q=null)});return Q=o,o},ct=t=>{if(!t)return!1;const r=L();return r===void 0?Ur(t):r.some(s=>s.id===t)},xt=t=>L()?.find(r=>r.id===t),X=(t,r)=>{if(r?.profileName)return r.profileName;const s=xt(t);return s?.name?s.name:Wr(t)},Be=(t,r,s,a)=>{const o=Y(t,r);if(a!==void 0){const p=et.get(o)??0;if(a<p)return;et.set(o,a)}else et.set(o,Ze.get(o)??0);const[,u]=yt(t,r);Se.add(o),ze.delete(o),u(s)},dt=(t,r,s,a=!1)=>{if(!t||!r||n.signal.aborted)return Promise.resolve();const o=Y(t,r);if(!a){if(Se.has(o)||qe.has(o))return Promise.resolve();const g=ze.get(o);if(g!==void 0&&Date.now()-g<Ye)return Promise.resolve()}const u=Ee(o);qe.add(o);const p=m().getState({sessionID:t,profileId:r},O(s)).then(g=>{n.signal.aborted||Be(t,r,g,u)}).catch(()=>{ze.set(o,Date.now())}).finally(()=>{qe.delete(o)});return tt.set(o,p),p.finally(()=>{tt.get(o)===p&&tt.delete(o)}),p},xe=(t,r,s=!1)=>{if(n.signal.aborted)return Promise.resolve(void 0);const a=t??"*";if(!s){if(t&&Le.has(t)||ke.has(a))return Promise.resolve(void 0);const o=he.get(a);if(o!==void 0&&Date.now()-o<Ye)return Promise.resolve(void 0)}return ke.add(a),t&&St(t)[1](!0),m().getAuthStatus({...t?{profileId:t}:{},...s?{force:!0}:{}},O(r)).then(o=>{if(!n.signal.aborted){he.delete(a);for(const u of o.statuses)Re(u.profileId,u.auth);return o}}).catch(()=>{he.set(a,Date.now())}).finally(()=>{ke.delete(a),t&&St(t)[1](!1)})},xn=(t,r,s)=>{if(!t||!r)return;const a=Y(t,r),o=!Se.has(a)&&!qe.has(a)&&(()=>{const p=ze.get(a);return p===void 0||Date.now()-p>=Ye})(),u=!Le.has(r)&&!ke.has(r)&&!ke.has("*")&&(()=>{const p=he.get(r);return p===void 0||Date.now()-p>=Ye})();nt.has(r)||(nt.add(r),queueMicrotask(()=>{m().getLiveQuota({profileId:r},O(s)).then(p=>{const[g,l]=wt(r);p.live&&p.live.windows.length>0&&(!g()||p.live.at>g().at)&&l(p.live)}).catch(()=>nt.delete(r))})),!(!o&&!u)&&queueMicrotask(()=>{i.untrack(()=>{be(s),o&&dt(t,r,s,!1),u&&xe(r,s,!1)})})},Te=(t,r,s=!1)=>{if(!t||n.signal.aborted)return Promise.resolve(void 0);const a=oe.get(t);if(a&&!s)return a;const[,o]=$t(t),[,u]=Wt(t);u(!0);const p=m().getUsage({profileId:t,force:s},O(r)).then(g=>{if(!n.signal.aborted)return oe.get(t)===p&&o(g),g}).catch(g=>{if(n.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return oe.get(t)===p&&o(l),l}).finally(()=>{oe.get(t)===p&&(oe.delete(t),u(!1))});return oe.set(t,p),p},Qt=async(t,r)=>{const s=se(),a=r??s?.directory,o=[xe(t,a,!0),be(a,!0),Te(t,a,!0)],u=new Set;s&&(u.add(s.sessionID),o.push(dt(s.sessionID,t,a,!0)));const p=`\0${t}`;for(const g of $e.keys()){if(!g.endsWith(p))continue;const l=g.slice(0,-p.length);!l||u.has(l)||(u.add(l),o.push(dt(l,t,a,!0)))}await Promise.all(o)},_t=async(t,r)=>{const s=n.screen.current();if(!s)return!1;const a=()=>{const o=s.composer.model(),u=n.sessions.current()?.server??kt()[0],p=r?{directory:r}:n.sessions.current()?.location,l=(u?.data.location.model.list(p)??[]).filter(b=>b.providerID===t),P=[];o?.modelID&&l.some(b=>(b.modelID??b.id)===o.modelID)&&P.push(o.modelID);for(const b of l){const w=b.modelID??b.id;w&&!P.includes(w)&&P.push(w)}for(const b of["claude-opus-5-5","claude-sonnet-5-5"])P.includes(b)||P.push(b);for(const b of P)if(s.composer.setModel({providerID:t,modelID:b}))return!0;return!1};return a()?!0:(await lt(r),a())},Gt=async(t,r)=>{const[s,a]=J(t),o=i.untrack(s);o&&a({...o,cancelling:!0});try{await m().cancelLogin({profileId:t},O(r))}catch(u){n.toast.show({title:"Failed to cancel sign-in",description:U(u),variant:"error"})}finally{const u=i.untrack(s);u&&u.cancelling&&a({...u,cancelling:!1})}},_n=async(t,r,s)=>{const a=r.trim();if(!a)return!1;const[o,u]=J(t),p=i.untrack(o);p&&u({...p,submittingCode:!0});try{const g=await m().submitLoginCode({profileId:t,code:a},O(s));if(!g.submitted){const l=i.untrack(o);l&&u({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const l=i.untrack(o);return l&&u({...l,submittingCode:!1,message:U(g)}),!1}finally{const g=i.untrack(o);g&&g.submittingCode&&u({...g,submittingCode:!1})}},Pn=t=>{const[r,s]=J(t),a=i.untrack(r);a&&!a.active&&s(void 0)},Oe=(t,r,s)=>{if(n.signal.aborted)return Promise.resolve(void 0);const a=ve.get(t);if(a)return a;const o=X(t,void 0),[,u]=J(t);u({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),pe.get(t)?.dismiss();const p=n.toast.show({title:`Signing in to ${o}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{Gt(t,r)}}]});pe.set(t,p);const g=m().loginProfile({profileId:t},O(r)).then(async l=>{if(!n.signal.aborted){if(Re(l.profileId,l.auth),u({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Qt(l.profileId,r),n.signal.aborted)return l;n.toast.show({title:`${X(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?n.toast.show({title:`${X(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?n.toast.show({title:`${X(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):n.toast.show({title:l.status==="timeout"?`${X(l.profileId,void 0)} sign-in timed out`:`${X(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(n.signal.aborted)return;const P=U(l);u({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:P,submittingCode:!1,cancelling:!1}),n.toast.show({title:`${o} sign-in failed`,description:P,variant:"error"})}).finally(()=>{ve.get(t)===g&&ve.delete(t),pe.get(t)===p&&pe.delete(t),p.dismiss()});return ve.set(t,g),g},Kt=[],_e=m().events;_e?.on&&Kt.push(_e.on("profilesChanged",t=>{const r=t?.data;r&&(ge=0,re(r.profiles),st(r.profiles),r.reason==="removed"&&Ht(r.profileId),lt(se()?.directory))},{signal:n.signal}),_e.on("loginProgress",t=>{const r=t?.data;if(!r)return;const[s,a]=J(r.profileId),o=i.untrack(s),u=ei(r.phase),p=r.authUrl??(r.phase==="awaiting_browser"||r.phase==="awaiting_code"||r.phase==="verifying"?o?.authUrl??null:null);a({profileId:r.profileId,active:u,phase:r.phase,authUrl:p,commandHint:r.commandHint??(r.phase==="tty_required"?o?.commandHint??null:null),message:r.message,submittingCode:u?o?.submittingCode??!1:!1,cancelling:u?o?.cancelling??!1:!1}),r.phase==="authenticated"&&!ve.has(r.profileId)&&Qt(r.profileId,se()?.directory)},{signal:n.signal}),_e.on("authChanged",t=>{const r=t?.data;r&&(Re(r.profileId,r.auth),r.auth.status==="authenticated"&&!ve.has(r.profileId)&&fe.get(r.profileId)?.[0]()?.error&&Te(r.profileId,se()?.directory,!0))},{signal:n.signal}),_e.on("activityChanged",t=>{const r=t?.data;if(!r?.sessionID||!r.profileId||!Array.isArray(r.items))return;const s=Y(r.sessionID,r.profileId);at.add(s),Nt(s),ot(r.sessionID,r.profileId)[1](r.items)},{signal:n.signal}),_e.on("usageChanged",t=>{const r=t?.data?.profileId,s=t?.data?.live;if(r&&s&&s.windows.length>0){const[a,o]=wt(r);(!a()||s.at>=a().at)&&o(s)}!r||!fe.has(r)||oe.has(r)||m().getUsage({profileId:r,cachedOnly:!0},O(se()?.directory)).then(a=>{if(n.signal.aborted||a.error||a.buckets.length===0||oe.has(r))return;const o=fe.get(r);!o||a.fetchedAt<(o[0]()?.fetchedAt??0)||o[1](a)}).catch(()=>{})},{signal:n.signal})),queueMicrotask(()=>{be(),Pt()});const[Fe,Vt]=i.createSignal(void 0);function Pt(t){return m().getChatDefaults({},O(t)).then(r=>{n.signal.aborted||Vt(r)}).catch(()=>{})}function In(t){const[r,s]=i.createSignal(void 0),[a,o]=i.createSignal(!1),[u,p]=i.createSignal(null),g=`clm-defaults-${Math.random().toString(36).slice(2,8)}`,l=()=>{p(null),m().getChatDefaults({},O(t.directory)).then(b=>{n.signal.aborted||s(b)}).catch(b=>{n.signal.aborted||p(U(b))})};l();const P=async b=>{if(!a()){o(!0);try{const w=await m().setChatDefaults(b,O(t.directory));n.signal.aborted||(s(w),Vt(w))}catch(w){n.toast.show({title:"Couldn't save the settings",description:U(w),variant:"error"})}finally{o(!1)}}};return(()=>{var b=Zn();return b.firstChild,e.insert(b,e.createComponent(i.Show,{get when(){return r()},get fallback(){return e.createComponent(i.Show,{get when(){return u()},get fallback(){return(()=>{var w=er(),k=w.firstChild;return e.insert(w,e.createComponent(n.ui.Loader,{size:"small"}),k),w})()},children:w=>(()=>{var k=tr(),y=k.firstChild;return y.firstChild,e.insert(y,w,null),e.insert(k,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",onClick:l,children:"Retry"}),null),k})()})},children:w=>[(()=>{var k=Bt();return e.insert(k,e.createComponent(n.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return w().codeMode},onChange:y=>{P({codeMode:y})},get disabled(){return a()}})),k})(),nr(),(()=>{var k=rr(),y=k.firstChild;return e.setAttribute(y,"id",`${g}-mode`),k})(),(()=>{var k=ir();return e.setAttribute(k,"aria-labelledby",`${g}-mode`),e.insert(k,e.createComponent(i.For,{each:mt,children:y=>(()=>{var v=un(),d=v.firstChild;return v.$$click=()=>{P({mode:y.id})},e.insert(d,()=>y.label),e.insert(v,e.createComponent(i.Show,{get when(){return w().mode===y.id},get children(){var f=dn();return e.insert(f,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),f}}),null),e.effect(f=>{var $=w().mode===y.id,E=a(),q=y.detail;return $!==f.e&&e.setAttribute(v,"aria-pressed",f.e=$),E!==f.t&&(v.disabled=f.t=E),q!==f.a&&e.setAttribute(v,"title",f.a=q),f},{e:void 0,t:void 0,a:void 0}),v})()})),k})(),ar(),(()=>{var k=Bt();return e.insert(k,e.createComponent(n.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return w().remember},onChange:y=>{P({remember:y})},get disabled(){return a()}})),k})(),or()]}),null),b})()}function It(t){const[r,s]=i.createSignal(""),[a,o]=i.createSignal(null);let u;i.onCleanup(()=>{u!==void 0&&clearTimeout(u)});const p=()=>je(t.profileId)[0](),g=()=>St(t.profileId)[0](),l=()=>J(t.profileId)[0](),P=()=>{const v=p()?.status;return v==="unauthenticated"||v==="expired"},b=()=>{const v=l();return v?.active||v&&(v.phase==="tty_required"||v.phase==="error"||v.phase==="timeout")?!0:P()||!!(t.showWhenHealthy&&p()?.status==="authenticated")},w=async(v,d)=>{try{await n.system.copy(v),o(d),u!==void 0&&clearTimeout(u),u=setTimeout(()=>{u=void 0,!n.signal.aborted&&a()===d&&o(null)},1800)}catch(f){n.toast.show({title:"Copy failed",description:U(f),variant:"error"})}},k=async()=>{const v=r().trim();if(!v)return;await _n(t.profileId,v,t.directory)&&s("")},y=()=>{const v=l();return v?.active?"info":v?.phase==="error"||v?.phase==="timeout"?"danger":v?.phase==="tty_required"||P()?"warning":"neutral"};return e.createComponent(i.Show,{get when(){return b()},get children(){var v=lr();return e.insert(v,e.createComponent(i.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(i.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(i.Show,{get when(){return P()},get fallback(){return e.createComponent(i.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,E=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),e.insert(E,(()=>{var q=e.memo(()=>!!p()?.accountEmail);return()=>q()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),d})()},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,E=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(E,()=>Ot(l().phase)),e.insert($,e.createComponent(i.Show,{get when(){return l()?.message},get children(){var q=Tt();return e.insert(q,()=>l().message),q}}),null),d})(),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Oe(t.profileId,t.directory)},children:"Try again"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>Pn(t.profileId),children:"Dismiss"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,E=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert($,e.createComponent(i.Show,{get when(){return l()?.message??p()?.message},children:q=>(()=>{var R=Tt();return e.insert(R,q),R})()}),null),d})(),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Oe(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,E=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),d})(),e.createComponent(i.Show,{get when(){return l()?.commandHint},children:d=>(()=>{var f=cr(),$=f.firstChild;return e.insert($,d),e.insert(f,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{w(d(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),f})()}),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Oe(t.profileId,t.directory)},children:"Retry"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,E=$.firstChild;return e.insert(f,e.createComponent(n.ui.Loader,{size:"small"})),e.insert(E,()=>Ot(l().phase)),e.insert($,e.createComponent(i.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Ot(l().phase)},get children(){var q=Tt();return e.insert(q,()=>l().message),q}}),null),d})(),e.createComponent(i.Show,{get when(){return l()?.authUrl},children:d=>(()=>{var f=Ve();return e.insert(f,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>n.system.openExternal(d()),children:"Open link"}),null),e.insert(f,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{w(d(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),f})()}),e.createComponent(i.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var d=sr();return e.insert(d,e.createComponent(n.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return r()},onInput:s,onSubmit:()=>{k()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!r().trim()},onClick:()=>{k()},children:"Submit"}),null),d}}),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{Gt(t.profileId,t.directory)},children:"Cancel"})),d})()]}})),e.effect(d=>{var f=y(),$=P()||l()?.phase==="error"?"alert":void 0;return f!==d.e&&e.setAttribute(v,"data-tone",d.e=f),$!==d.t&&e.setAttribute(v,"role",d.t=$),d},{e:void 0,t:void 0}),v}})}function Dn(t,r){C(s=>{const[a,o]=i.createSignal(!1),[u,p]=i.createSignal(!1),[g,l]=i.createSignal(null),P=async()=>{if(!u()){l(null),p(!0);try{const b=await m().removeProfile({profileId:t.id,deleteConfigDir:a()},O(r));re(b.profiles),st(b.profiles),Ht(b.removedId),await lt(r),n.screen.current()?.composer.model()?.providerID===b.removedId&&b.profiles.length>0&&await _t(b.profiles[0].id,r),n.toast.show({title:`Removed ${t.name}`,description:b.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),s.close()}catch(b){l(U(b))}finally{p(!1)}}};return e.createComponent(n.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var b=pt();return e.insert(b,e.createComponent(n.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return u()},get onClick(){return s.close},children:"Cancel"}),null),e.insert(b,e.createComponent(n.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return u()},onClick:()=>{P()},children:"Remove profile"}),null),b})()},get children(){var b=ur(),w=b.firstChild,k=w.nextSibling;return e.insert(w,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(k,e.createComponent(n.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return a()},onChange:o,get disabled(){return u()}})),e.insert(b,e.createComponent(i.Show,{get when(){return a()},get children(){var y=dr(),v=y.firstChild,d=v.nextSibling,f=d.firstChild,$=f.nextSibling;return e.insert(v,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert($,()=>t.configDir),y}}),null),e.insert(b,e.createComponent(i.Show,{get when(){return g()},children:y=>(()=>{var v=pn(),d=v.firstChild,f=d.nextSibling;return e.insert(d,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(f,y),v})()}),null),b}})})}function Dt(t){const s=se()?.directory;be(s),C(a=>{const o=t?.trim()??"",[u,p]=i.createSignal(o),[g,l]=i.createSignal(o?bn(o):""),[P,b]=i.createSignal(!1),[w,k]=i.createSignal(""),[y,v]=i.createSignal(!0),[d,f]=i.createSignal(!0),[$,E]=i.createSignal(!1),[q,R]=i.createSignal(null),[W,Ne]=i.createSignal(null),[z,Z]=i.createSignal(!1),le=i.createMemo(()=>{const _=new Set,S=new Set((L()??[]).map(I=>I.id)),D=s?{directory:s}:n.sessions.current()?.location;for(const I of kt()){const G=I.data.location.provider.list(D)??[];for(const te of G)S.has(te.id)||_.add(te.id)}return _}),ee=i.createMemo(()=>{const _=g().trim(),S=u().trim().length>0;return!_&&!S&&!P()?null:yn(_,L()??[],le())}),ce=i.createMemo(()=>{const _=w().trim();return _||wn(g(),L()??[],n.desktop?.os)}),de=()=>!$()&&u().trim().length>0&&yn(g(),L()??[],le())===null;i.createEffect(()=>{if(!z())return;const _=W();if(!_)return;const S=J(_.id)[0]();S&&!S.active&&S.phase==="authenticated"&&(Z(!1),a.close())});const Pe=_=>{p(_),R(null),P()||l(bn(_))},me=_=>{b(!0),l(_.toLowerCase()),R(null)},ye=async()=>{if(n.desktop)try{const S=(await n.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];S&&(k(S),R(null))}catch(_){R(U(_))}},ue=async()=>{if(!de())return;const _=u().trim(),S=g().trim(),D=w().trim();R(null),E(!0);try{const I=await m().addProfile({name:_,id:S,...D?{configDir:D}:{}},O(s));re(I.profiles),st(I.profiles),Re(I.profile.id,I.auth),await lt(s),d()&&await _t(I.profile.id,s),n.toast.show({title:`Added ${I.profile.name}`,description:I.profile.configDir,variant:"success"}),y()&&I.auth.status!=="authenticated"?(Ne(I.profile),Z(!0),Oe(I.profile.id,s)):a.close()}catch(I){R(U(I))}finally{E(!1)}};return e.createComponent(n.ui.Dialog,{get title(){return e.memo(()=>!!W())()?`Sign in to ${W().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!W())()?`Profile "${W().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(i.Show,{get when(){return!W()},get fallback(){return(()=>{var _=pt();return e.insert(_,e.createComponent(n.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const S=W()?.id;return S&&J(S)[0]()?.active?"Skip for now":"Done"})()}})),_})()},get children(){var _=pt();return e.insert(_,e.createComponent(n.ui.Button,{variant:"neutral",get disabled(){return $()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(_,e.createComponent(n.ui.Button,{variant:"contrast",icon:"plus",get busy(){return $()},get disabled(){return!de()},onClick:()=>{ue()},children:"Add profile"}),null),_}})},get children(){var _=mn();return e.insert(_,e.createComponent(i.Show,{get when(){return W()},get fallback(){return[(()=>{var S=pr();return S.firstChild,e.insert(S,e.createComponent(n.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return u()},onInput:Pe,onSubmit:()=>{ue()},get disabled(){return $()},autofocus:!0}),null),S})(),(()=>{var S=mr();return S.firstChild,e.insert(S,e.createComponent(n.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:me,onSubmit:()=>{ue()},get disabled(){return $()},get invalid(){return!!ee()}}),null),e.insert(S,e.createComponent(i.Show,{get when(){return ee()},get fallback(){return fr()},children:D=>(()=>{var I=hr();return e.insert(I,D),I})()}),null),S})(),(()=>{var S=gr(),D=S.firstChild,I=D.nextSibling,G=I.firstChild,te=I.nextSibling,Mt=te.firstChild,At=Mt.nextSibling;return e.insert(G,e.createComponent(n.ui.TextInput,{label:"Config Folder",get placeholder(){return wn(g(),L()??[],n.desktop?.os)},get value(){return w()},onInput:Ue=>{k(Ue),R(null)},get disabled(){return $()}})),e.insert(I,e.createComponent(i.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return $()},onClick:()=>{ye()},children:"Browse"})}}),null),e.insert(At,ce),S})(),(()=>{var S=Bt();return e.insert(S,e.createComponent(n.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return y()},onChange:v,get disabled(){return $()}}),null),e.insert(S,e.createComponent(n.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return d()},onChange:f,get disabled(){return $()}}),null),S})(),e.createComponent(i.Show,{get when(){return q()},children:S=>(()=>{var D=pn(),I=D.firstChild,G=I.nextSibling;return e.insert(I,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(G,S),D})()})]},children:S=>[(()=>{var D=vr(),I=D.firstChild,G=I.firstChild,te=G.nextSibling;return e.insert(G,()=>S().name),e.insert(te,()=>S().id),D})(),(()=>{var D=br();return e.insert(D,()=>S().configDir),D})(),e.createComponent(It,{get profileId(){return S().id},directory:s,showWhenHealthy:!0})]})),_}})})}function Yt(){const r=se()?.directory;C(s=>{const[a,o]=i.createSignal(!1),[u,p]=i.createSignal(null),g=async w=>{o(!0);try{await be(r,!0),await xe(void 0,r,w)}finally{o(!1)}};queueMicrotask(()=>{g(!1)});const l=()=>n.screen.current()?.composer.model()?.providerID,P=async w=>{if(!u()){p(w);try{await _t(w,r)||n.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},b=async w=>{if(n.desktop)try{await n.desktop.reveal(w)||n.toast.show({title:"Profile folder does not exist on disk yet",description:w,variant:"default"})}catch(k){n.toast.show({title:"Could not reveal folder",description:U(k),variant:"error"})}};return e.createComponent(n.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var w=pt();return e.insert(w,e.createComponent(n.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(w,e.createComponent(n.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{s.close(),Dt()},children:"Add profile"}),null),e.insert(w,e.createComponent(n.ui.Button,{variant:"contrast",get onClick(){return s.close},children:"Done"}),null),w})()},get children(){var w=mn();return e.insert(w,e.createComponent(i.Show,{get when(){return L()!==void 0},get fallback(){return(()=>{var k=wr(),y=k.firstChild;return e.insert(k,e.createComponent(n.ui.Loader,{size:"small"}),y),k})()},get children(){return e.createComponent(i.Show,{get when(){return(L()??[]).length>0},get fallback(){return Cr()},get children(){var k=yr();return e.insert(k,e.createComponent(i.For,{get each(){return(L()??[]).map(y=>y.id)},children:y=>{const v=()=>xt(y),d=()=>je(y)[0]()??v()?.auth,f=()=>J(y)[0](),$=()=>Xr(d()?.status),E=()=>Zr(v()?.source),q=()=>l()===y,R=()=>v()?.source==="config",W=()=>R()||v()?.removable===!1,Ne=()=>{const z=f();return z?z.active||z.phase==="tty_required"||z.phase==="error"||z.phase==="timeout":!1};return e.createComponent(i.Show,{get when(){return v()},children:z=>(()=>{var Z=$r(),le=Z.firstChild,ee=le.firstChild,ce=ee.firstChild,de=ce.firstChild,Pe=de.nextSibling,me=Pe.nextSibling,ye=me.nextSibling,ue=ce.nextSibling,_=ue.firstChild,S=ee.nextSibling;return e.insert(de,()=>z().name),e.insert(Pe,()=>z().id),e.insert(me,()=>$().label),e.insert(ce,e.createComponent(i.Show,{get when(){return E()},children:D=>(()=>{var I=fn();return e.insert(I,D),I})()}),ye),e.insert(ye,()=>Cn(z().autoCompactWindow)),e.insert(ee,e.createComponent(i.Show,{get when(){return d()?.accountEmail||d()?.subscriptionType},get children(){var D=gn();return e.insert(D,()=>[d()?.accountEmail,d()?.subscriptionType].filter(Boolean).join(" · ")),D}}),ue),e.insert(_,()=>z().configDir),e.insert(ue,e.createComponent(i.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(n.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${z().name}`},size:"small",variant:"ghost-muted",onClick:()=>{b(z().configDir)}})}})}}),null),e.insert(S,e.createComponent(n.ui.Button,{size:"small",get variant(){return q()?"neutral":"contrast"},get icon(){return q()?"check-small":void 0},get busy(){return u()===z().id},get disabled(){return q()||!n.screen.current()},onClick:()=>{P(z().id)},get children(){return q()?"In use":"Use"}}),null),e.insert(S,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!f()?.active},onClick:()=>{Oe(z().id,r)},get children(){return d()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(S,e.createComponent(n.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return W()},onClick:()=>Dn(z(),r),children:"Remove"}),null),e.insert(Z,e.createComponent(i.Show,{get when(){return W()},get children(){var D=gn();return e.insert(D,()=>R()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),D}}),null),e.insert(Z,e.createComponent(i.Show,{get when(){return Ne()},get children(){return e.createComponent(It,{get profileId(){return z().id},directory:r})}}),null),e.effect(D=>{var I=q()?"true":"false",G=$().tone,te=z().configDir;return I!==D.e&&e.setAttribute(Z,"data-active",D.e=I),G!==D.t&&e.setAttribute(me,"data-tone",D.t=G),te!==D.a&&e.setAttribute(_,"title",D.a=te),D},{e:void 0,t:void 0,a:void 0}),Z})()})}})),k}})}}),null),e.insert(w,e.createComponent(In,{directory:r}),null),w}})})}function Mn(t){const r=i.createUniqueId(),[s,a]=i.createSignal(null),[o,u]=i.createSignal(null),[p,g]=i.createSignal(!1),[l,P]=i.createSignal(null),[b,w]=i.createSignal(Date.now());let k=i.untrack(()=>{const c=t.screen.composer.model()?.providerID;return ct(c)?c:""});const y=()=>{const c=t.screen.composer.model()?.providerID;return ct(c)?(k=c,c):k},v=()=>t.session.id,d=()=>t.session.directory,f=()=>{const c=y();return c?ot(v(),c)[0]():[]},[$,E]=i.createSignal(Date.now());i.createEffect(()=>{const c=y(),M=v(),B=d();c&&i.untrack(()=>Ut(M,c,B,!0))});const q=i.createMemo(()=>[...f()].sort((c,M)=>+(c.kind==="task")-+(M.kind==="task"))),[R,W]=i.createSignal(!1),Ne=i.createMemo(()=>f().length>0&&R());i.createEffect(()=>{if(!Ne())return;E(Date.now());const c=setInterval(()=>E(Date.now()),1e3);i.onCleanup(()=>clearInterval(c))});const z=()=>{const c=y();return c?yt(v(),c)[0]():void 0},Z=()=>{const c=y();return c?$t(c)[0]():void 0},le=()=>{const c=y();return c?Wt(c)[0]():!1},ee=()=>{const c=y();return c?je(c)[0]():void 0},ce=()=>{const c=y();return c?J(c)[0]():void 0};i.createEffect(()=>{const c=v(),M=y(),B=d();M&&i.untrack(()=>{be(B),dt(c,M,B,!0),xe(M,B,!1),Te(M,B,!1).then(()=>{n.signal.aborted||w(Date.now())})})});const de=()=>z()?.mode??Fe()?.mode??"auto",Pe=()=>mt.find(c=>c.id===de())??mt[1],me=()=>{const c=y();return c?xt(c):void 0},ye=()=>{const c=y();return c?X(c,z()):"Claude"},ue=()=>Cn(z()?.autoCompactWindow??me()?.autoCompactWindow),_=()=>{const c=ee()?.status;return c==="unauthenticated"||c==="expired"},S=()=>{const c=z();return c?.busy?"busy":ce()?.active||_()?"warning":c?.lastError?"error":c?.connected?"connected":"idle"},D=()=>{const c=z();return c?.busy?"Running":ce()?.active?"Signing in":_()?"Sign in required":c?.lastError?"Error":c?.connected?"Connected":"Standby"},I=()=>{const c=me()?.configDir,M=ee()?.accountEmail;return`${ye()} — ${D()}${M?` · ${M}`:""}${c?` (${c})`:""}`},G=()=>l()??z()?.lastError??null,te=()=>_()||ce()?.active?null:Yr(Z()?.credentialExpiresAt??ee()?.credentialExpiresAt,b()),Mt=async c=>{const M=y();if(!M||s()!==null||de()===c)return;const B=v(),ie=d();P(null),a(c);const we=Y(B,M),ne=Ee(we);try{const ae=await m().setMode({sessionID:B,profileId:M,mode:c},O(ie));Be(B,M,ae,ne),Fe()?.remember&&Pt(ie)}catch(ae){P(U(ae))}finally{a(null)}},At=()=>z()?.chrome??!1,Ue=()=>z()?.codeModeEnabled??Fe()?.codeMode??!0,Xt=()=>z()?.relayedToolCount??0,qn=async c=>{const M=y();if(!M||o()!==null||Ue()===c)return;const B=v(),ie=d();P(null),u(c);const we=Y(B,M),ne=Ee(we);try{const ae=await m().setCodeMode({sessionID:B,profileId:M,enabled:c},O(ie));Be(B,M,ae,ne),Fe()?.remember&&Pt(ie)}catch(ae){P(U(ae))}finally{u(null)}},zn=async()=>{const c=y();if(!c||p())return;const M=v(),B=d();P(null),g(!0);const ie=Y(M,c),we=Ee(ie);try{const ne=await m().resetSession({sessionID:M,profileId:c},O(B));Be(M,c,ne,we),n.toast.show({title:`${X(c,ne)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(ne){P(U(ne))}finally{g(!1)}},Ln=async c=>{const M=y();if(M){P(null);try{await m().stopBackgroundTask({sessionID:v(),profileId:M,taskId:c},O(d()))}catch(B){P(U(B))}}},En=()=>{const c=y();!c||le()||Te(c,d(),!0).then(()=>{n.signal.aborted||w(Date.now())})},Zt=`${r}-mode`,en=`${r}-mode-hint`,jn=`${r}-codemode-hint`;return(()=>{var c=_r(),M=c.firstChild,B=M.firstChild,ie=B.firstChild,we=ie.nextSibling,ne=B.nextSibling,ae=ne.firstChild,We=M.nextSibling,tn=We.firstChild,Rn=tn.firstChild,qt=tn.nextSibling,nn=qt.nextSibling,zt=We.nextSibling,rn=zt.firstChild,Bn=rn.nextSibling,Lt=zt.nextSibling,an=Lt.firstChild,Tn=an.firstChild,ut=Tn.nextSibling,On=ut.firstChild,Fn=an.nextSibling,on=Lt.nextSibling,Et=on.firstChild;return e.insert(we,ye),e.insert(ne,e.createComponent(i.Show,{get when(){return ee()?.subscriptionType},children:x=>(()=>{var A=fn();return e.insert(A,x),A})()}),ae),e.insert(ae,ue),e.insert(c,e.createComponent(i.Show,{get when(){return y()},children:x=>e.createComponent(It,{get profileId(){return x()},get directory(){return d()}})}),We),e.insert(c,e.createComponent(i.Show,{get when(){return G()},children:x=>(()=>{var A=Pr(),N=A.firstChild,T=N.nextSibling;return e.insert(N,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(T,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),We),e.insert(c,e.createComponent(i.Show,{get when(){return te()},children:x=>(()=>{var A=Ir(),N=A.firstChild,T=N.nextSibling;return e.insert(N,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(T,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),We),e.setAttribute(Rn,"id",Zt),e.setAttribute(qt,"aria-labelledby",Zt),e.insert(qt,e.createComponent(i.For,{each:mt,children:x=>{const A=()=>de()===x.id,N=()=>s()===x.id;return(()=>{var T=un(),Ie=T.firstChild;return T.$$click=()=>{Mt(x.id)},e.setAttribute(T,"aria-describedby",en),e.insert(Ie,()=>x.label),e.insert(T,e.createComponent(i.Show,{get when(){return!N()},get fallback(){return e.createComponent(n.ui.Loader,{size:"small"})},get children(){return e.createComponent(i.Show,{get when(){return A()},get children(){var F=dn();return e.insert(F,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),F}})}}),null),e.effect(F=>{var j=A(),V=s()!==null;return j!==F.e&&e.setAttribute(T,"aria-pressed",F.e=j),V!==F.t&&(T.disabled=F.t=V),F},{e:void 0,t:void 0}),T})()}})),e.setAttribute(nn,"id",en),e.insert(nn,()=>Pe().detail),e.insert(rn,e.createComponent(n.ui.Switch,{get label(){return e.memo(()=>!!(Xt()>0&&Ue()))()?`OpenCode tools (${Xt()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return Ue()},onChange:x=>{qn(x)},get disabled(){return o()!==null}})),e.setAttribute(Bn,"id",jn),e.insert(zt,e.createComponent(i.Show,{get when(){return At()},get children(){var x=Sr(),A=x.firstChild;return e.insert(x,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"}),A),x}}),null),e.insert(c,e.createComponent(i.Show,{get when(){return f().length>0},get children(){var x=xr(),A=x.firstChild,N=A.firstChild,T=N.firstChild,Ie=N.nextSibling;return A.$$click=()=>W(!R()),e.insert(Ie,()=>Or(f())),e.insert(x,e.createComponent(i.Show,{get when(){return R()},get children(){var F=kr();return e.insert(F,e.createComponent(i.For,{get each(){return q()},children:j=>(()=>{var V=Mr(),De=V.firstChild,Me=De.firstChild,He=Me.nextSibling;return e.insert(De,e.createComponent(n.ui.Loader,{size:"small"}),Me),e.insert(Me,(()=>{var K=e.memo(()=>j.kind==="task");return()=>K()?j.description??"Background task":j.label})()),e.insert(He,()=>Nr($()-j.startedAt),null),e.insert(He,(()=>{var K=e.memo(()=>j.tools>0);return()=>K()?` · ${j.tools} ${j.tools===1?"tool":"tools"}`:""})(),null),e.insert(De,e.createComponent(i.Show,{get when(){return j.stoppable},get children(){var K=Dr();return K.$$click=()=>{Ln(j.id)},e.effect(()=>e.setAttribute(K,"title",j.kind==="task"?"Stop this command":"Stop this subagent")),K}}),null),e.insert(V,e.createComponent(i.Show,{get when(){return j.lastAction},children:K=>(()=>{var jt=Ar();return e.insert(jt,K),e.effect(()=>e.setAttribute(jt,"title",K())),jt})()}),null),e.effect(()=>e.setAttribute(Me,"title",j.description??j.label)),V})()})),F}}),null),e.effect(F=>{var j=R(),V=R();return j!==F.e&&e.setAttribute(A,"aria-expanded",F.e=j),V!==F.t&&e.setAttribute(T,"data-open",F.t=V),F},{e:void 0,t:void 0}),x}}),Lt),ut.$$click=En,e.insert(ut,e.createComponent(i.Show,{get when(){return le()},get fallback(){return e.createComponent(n.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(n.ui.Loader,{size:"small"})}}),On),e.insert(Fn,e.createComponent(i.Show,{get when(){return Z()},get fallback(){return(()=>{var x=hn();return e.insert(x,()=>le()?"Loading quota...":"Click Refresh to load quota."),x})()},children:x=>e.createComponent(i.Show,{get when(){return e.memo(()=>!x().error)()&&x().buckets.length>0},get fallback(){return(()=>{var A=hn();return e.insert(A,()=>x().error??"No quota data available."),A})()},get children(){return[e.createComponent(i.For,{get each(){return x().buckets},children:A=>{const N=Math.max(0,Math.min(100,Math.round(A.usedPercent))),T=Vr(N),Ie=gt(A.resetLabel);return(()=>{var F=Lr(),j=F.firstChild,V=j.firstChild,De=V.firstChild,Me=j.nextSibling,He=Me.firstChild;return e.insert(V,()=>A.label,De),e.insert(De,`${N}% used`),e.insert(j,e.createComponent(i.Show,{when:Ie,get children(){var K=zr();return e.insert(K,Ie),K}}),null),e.setAttribute(He,"data-tone",T),e.setStyleProperty(He,"width",`${N}%`),F})()}}),e.createComponent(i.Show,{get when(){return x().activity.length>0},get children(){var A=qr();return e.insert(A,e.createComponent(i.For,{get each(){return x().activity},children:N=>(()=>{var T=Er();return e.insert(T,()=>kn(N)),T})()})),A}})]}})})),e.insert(on,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{zn()},children:"Reset session"}),Et),e.insert(Et,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),Dt()},children:"Add profile"}),null),e.insert(Et,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),Yt()},children:"Manage"}),null),e.effect(x=>{var A=I(),N=S(),T=le();return A!==x.e&&e.setAttribute(M,"title",x.e=A),N!==x.t&&e.setAttribute(ie,"data-state",x.t=N),T!==x.a&&(ut.disabled=x.a=T),x},{e:void 0,t:void 0,a:void 0}),c})()}const An=t=>{const[r]=i.untrack(()=>wt(t)),[s]=i.untrack(()=>$t(t)),a=r(),o=s(),u=!!(a&&a.windows.length>0);if(o&&!o.error&&o.buckets.length>0&&(!u||o.fetchedAt>=a.at))return{percent:Math.max(...o.buckets.map(p=>p.usedPercent)),lines:o.buckets.map(p=>{const g=gt(p.resetLabel);return`${p.label}: ${Math.round(p.usedPercent)}% used${g?`, ${g}`:""}`})};if(a&&a.windows.length>0)return{percent:Math.max(...a.windows.map(p=>p.usedPercent)),lines:a.windows.map(p=>{const g=Kr[p.name]??p.name.replace(/_/g," "),l=p.resetLabel?gt(p.resetLabel):"";return`${g}: ${p.usedPercent}% used${l?`, ${l}`:""}`})}};n.add(Ce.ComposerPill,{id:"controls",order:1e3,show(t){const r=t.screen.composer.model()?.providerID;if(!ct(r))return;const s=t.session.id,a=t.session.directory,[o]=i.untrack(()=>yt(s,r)),[u]=i.untrack(()=>je(r)),[p]=i.untrack(()=>J(r));xn(s,r,a);const g=o(),l=u(),P=p(),b=g?.mode??Fe()?.mode??"auto",w=X(r,g),k=l?.status==="unauthenticated"||l?.status==="expired",[y]=i.untrack(()=>ot(s,r));i.untrack(()=>Ut(s,r,a));const v=Fr(y()),d=v?`${v} · ${vn[b]}`:vn[b];let f,$="Standby";g?.busy?(f="success",$="Running"):P?.active?(f="warning",$="Signing in..."):k?(f="warning",$="Sign in required"):g?.lastError?(f="danger",$="Error"):g?.connected&&(f="success",$="Connected");const E=`${w} — ${$}`,q=An(r);if(!q)return{icon:"brain",label:d,title:E,tone:f};const R=Math.min(100,Math.max(0,Math.round(q.percent/Xe)*Xe)),W=q.percent>=90?"danger":q.percent>=75?"warning":void 0;return{icon:n.icons[`quota${R}`]??"brain",label:q.percent>=75?`${Math.round(q.percent)}% · ${d}`:d,title:`${E}
${q.lines.join(`
`)}`,tone:W??f}},menu:t=>Mn(t)});const Jt=async t=>{const r=n.screen.current()?.composer.model()?.providerID;if(ct(r))return r;const s=await be(t)??L()??[];if(s.length!==0)return s.length===1?s[0].id:i.runWithOwner(h,()=>n.dialogs.select({title:"Claude Multiuser: Select Profile",options:s.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return n.add(Ce.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const r=typeof t=="string"?t.trim():"";Dt(r||void 0)}})),n.add(Ce.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{Yt()}})),n.add(Ce.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=se();if(!t){n.toast.show({title:"No active session to reset",variant:"default"});return}const r=await Jt(t.directory);if(!r)return;const s=Y(t.sessionID,r),a=Ee(s);try{const o=await m().resetSession({sessionID:t.sessionID,profileId:r},O(t.directory));Be(t.sessionID,r,o,a),n.toast.show({title:`${X(r,o)} session reset`,variant:"success"})}catch(o){n.toast.show({title:"Failed to reset Claude session",description:U(o),variant:"error"})}}})),n.add(Ce.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=se(),r=await Jt(t?.directory);if(!r){n.toast.show({title:"No Claude profile selected",variant:"default"});return}const s=X(r,void 0),a=n.toast.show({title:`Fetching ${s} quota...`,variant:"loading",persistent:!0});try{const o=await Te(r,t?.directory,!0);if(!o||n.signal.aborted)return;n.toast.show({title:o.error?`${s} quota error`:`${s} Quota & Resets`,description:Jr(o),variant:o.error?"error":"default",duration:1e4})}catch(o){n.toast.show({title:`${s} quota error`,description:U(o),variant:"error"})}finally{a.dismiss()}}})),()=>{for(const t of Kt)try{t()}catch{}for(const t of pe.values())try{t.dismiss()}catch{}pe.clear(),ve.clear(),$e.clear(),Se.clear(),qe.clear(),ze.clear(),Ze.clear(),et.clear(),tt.clear(),fe.clear(),ht.clear(),oe.clear(),rt.clear(),bt.clear(),Le.clear(),ke.clear(),he.clear(),it.clear()}}});e.delegateEvents(["click"]);exports.default=ni;
