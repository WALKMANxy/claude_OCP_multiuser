"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),i=require("solid-js"),$e=require("@opencode/plugin/gui"),Un=require("@opencode/plugin/rpc"),Q={anyOf:[{type:"string"},{type:"null"}]},$n={anyOf:[{type:"number"},{type:"null"}]},sn={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:$n,resetLabel:Q},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},kn={type:"string",enum:["auto","accept-edits","default","plan"]},Wn={type:"string",enum:["default","discovered","config","custom"]},Hn={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},Je={type:"object",properties:{status:Hn,accountEmail:Q,subscriptionType:Q,credentialExpiresAt:Q,checkedAt:$n,message:Q},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Qe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Wn,removable:{type:"boolean"},auth:Je},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Qn={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Gn={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Kn={type:"object",properties:{profileId:{type:"string"},status:Gn,auth:Je,authUrl:Q,commandHint:Q,message:Q},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Rt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Vn={type:"object",properties:{id:{type:"string"},kind:{type:"string",enum:["subagent","task"]},label:{type:"string"},description:{type:"string"},startedAt:{type:"number"},tools:{type:"number"},lastAction:{type:"string"},background:{type:"boolean"},stoppable:{type:"boolean"},backgroundable:{type:"boolean"}},required:["id","kind","label","startedAt","tools"],additionalProperties:!1},ln={type:"array",items:Vn},cn={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},Ge={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:kn,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:Q,autoCompactWindow:{type:"number"},lastError:Q},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},Yn={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Jn={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Xn={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:Yn},activity:{type:"array",items:Jn},credentialExpiresAt:Q,error:Q},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Zn=Un.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Qe}},required:["profiles"],additionalProperties:!1}},getState:{input:Rt,output:Ge},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:kn},required:["sessionID","profileId","mode"],additionalProperties:!1},output:Ge},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Ge},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Ge},resetSession:{input:Rt,output:Ge},stopBackgroundTask:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},taskId:{type:"string"}},required:["sessionID","profileId","taskId"],additionalProperties:!1},output:{type:"object",properties:{stopped:{type:"boolean"}},required:["stopped"],additionalProperties:!1}},backgroundTask:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},taskId:{type:"string"}},required:["sessionID","profileId","taskId"],additionalProperties:!1},output:{type:"object",properties:{moved:{type:"boolean"}},required:["moved"],additionalProperties:!1}},getActivity:{input:Rt,output:{type:"object",properties:{items:ln},required:["items"],additionalProperties:!1}},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:cn},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:cn},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Xn},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[sn,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Qe,profiles:{type:"array",items:Qe},auth:Je},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Qe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:Je},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Kn},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Qe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Qn,authUrl:Q,commandHint:Q,message:Q},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:Je},required:["profileId","auth"],additionalProperties:!1}},activityChanged:{schema:{type:"object",properties:{profileId:{type:"string"},sessionID:{type:"string"},items:ln},required:["profileId","sessionID","items"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:sn},required:["profileId"],additionalProperties:!1}}}});var er=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),tr=e.template("<div class=clm-loading-row><span>Loading settings..."),nr=e.template("<div class=clm-loading-row><span>Couldn't load the settings: "),Bt=e.template("<div class=clm-switch-group>"),rr=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),ir=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),ar=e.template("<div role=group class=clm-mode-grid>"),or=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat."),sr=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),dn=e.template("<span class=clm-check-icon aria-hidden=true>"),un=e.template("<button type=button class=clm-seg-btn><span>"),Tt=e.template("<p class=clm-auth-sub>"),Ke=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),lr=e.template("<div class=clm-code-row>"),Ve=e.template("<div class=clm-auth-actions>"),cr=e.template("<div class=clm-auth-box>"),dr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),ur=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),pr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),pt=e.template("<div class=clm-dlg-footer>"),pn=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),mn=e.template("<div class=clm-dlg>"),mr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),gr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),fr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),hr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),vr=e.template("<p class=clm-field-error>"),br=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),yr=e.template('<p class="clm-field-hint clm-mono">'),wr=e.template("<div class=clm-profile-list>"),Cr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),$r=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),gn=e.template("<p class=clm-field-hint>"),kr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),fn=e.template("<span class=clm-chip>"),Sr=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: on in this chat'),xr=e.template("<div class=clm-activity-list>"),_r=e.template('<div class=clm-sec><button type=button class="clm-sec-head clm-sec-toggle"><span class=clm-sec-title><span class=clm-caret aria-hidden=true>▸</span> Running now</span><span class=clm-sec-title>'),Pr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Ir=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Dr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Mr=e.template("<button type=button class=clm-usage-refresh>Background"),Ar=e.template("<button type=button class=clm-usage-refresh>Stop"),qr=e.template("<div class=clm-activity-row><div class=clm-activity-top><span class=clm-activity-label></span><span class=clm-activity-stats>"),zr=e.template('<span class="clm-activity-action clm-mono">'),hn=e.template("<p class=clm-hint>"),Lr=e.template("<div class=clm-usage-footer>"),Er=e.template("<span class=clm-usage-reset>"),jr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Rr=e.template("<span>");const Ye=1e4,Br=4e5,Tr=10080*60*1e3,Or=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Fr=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),vn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},mt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],ft=(n,h,C)=>`${n} ${n===1?h:C}`;function Nr(n){const h=n.filter(m=>m.kind==="task").length,C=n.length-h;return[C?ft(C,"agent","agents"):"",h?ft(h,"task","tasks"):""].filter(Boolean).join(" · ")}function Ur(n){const h=n.filter(m=>m.kind==="task").length,C=n.length-h;return C?ft(C,"agent","agents"):h?ft(h,"task","tasks"):""}function Wr(n){const h=Math.max(0,Math.floor(n/1e3));if(h<60)return`${h}s`;const C=Math.floor(h/60);return C<60?`${C}m ${h%60}s`:`${Math.floor(C/60)}h ${C%60}m`}function U(n){if(n instanceof Error)return n.message;if(typeof n=="string")return n;if(n&&typeof n=="object"){const h=n.message;if(typeof h=="string"&&h.trim().length>0)return h}try{const h=JSON.stringify(n);return h===void 0?String(n):h}catch{return String(n)}}function Hr(n){return!!(n&&n.startsWith("claude")&&n!=="claude-agent")}function Qr(n){const h=/^claude(\d+)$/.exec(n);return h?`Claude ${h[1]}`:n==="claude"?"Claude":n}function bn(n){const C=n.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(C.length===0)return"";let m;return C[0]==="claude"?C.length===1?m="claude":C.length===2&&/^\d+$/.test(C[1])?m=`claude${C[1]}`:m=C.join("-"):C[0].startsWith("claude")?m=C.join("-"):m=`claude-${C.join("-")}`,m.slice(0,48).replace(/-+$/,"")}function yn(n,h,C){const m=n.trim();return m?m==="claude"||m==="claude-agent"?`ID "${m}" is reserved so the built-in Claude Agent remains untouched.`:h.some(L=>L.id===m)?`A Claude profile with ID "${m}" already exists.`:Fr.has(m)||C.has(m)?`ID "${m}" conflicts with a built-in OpenCode provider.`:m.length<2||m.length>48?"Profile ID must be between 2 and 48 characters.":Or.test(m)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function wn(n,h,C){const m=n.trim()||"claude-custom",L=m.startsWith("claude")?`.${m}`:`.claude-${m}`;for(const re of h){const G=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(re.configDir);if(G&&G[1])return`${G[1]}${G[2]}${L}`}return C==="windows"?`~\\${L}`:`~/${L}`}function Cn(n){const h=typeof n=="number"&&Number.isFinite(n)&&n>0?n:Br;return h>=1e3?`${Math.round(h/1e3)}k`:String(h)}function Gr(n){const h=n.trim().replace(/^resets\s+/i,"");if(!h)return"";let C="";try{C=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(C){const m=` (${C})`;if(h.toLowerCase().endsWith(m.toLowerCase()))return h.slice(0,-m.length).trim()}return h}function gt(n){const h=Gr(n);return h?`resets ${h}`:""}const Xe=5;function Kr(n){const h='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(n<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${h}</svg>`;if(n>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${h}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const C=2.375,m=2*Math.PI*C,L=(n/100*m).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${h}<circle cx="8" cy="8" r="${C}" fill="none" stroke="currentColor" stroke-width="${2*C}" stroke-dasharray="${L} ${m.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const Vr=Object.fromEntries(Array.from({length:100/Xe+1},(n,h)=>[`quota${h*Xe}`,Kr(h*Xe)])),Yr={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function Jr(n){return n>=90?"low":n>=75?"warn":"ok"}function Sn(n){const h=n.requests.toLocaleString("en-US"),C=n.sessions.toLocaleString("en-US"),m=n.sessions===1?"session":"sessions";return`${n.window}: ${h} req · ${C} ${m}`}function Xr(n,h){if(!n)return null;const C=Date.parse(n);if(!Number.isFinite(C))return null;const m=C-h;if(m>Tr)return null;if(m<=0)return"Claude credentials expired. Sign in again to continue.";const L=Math.max(1,Math.ceil(m/6e4)),re=Math.floor(L/1440),G=Math.ceil(L/60),ge=re>=1?`${re} ${re===1?"day":"days"}`:G>=1?`${G} ${G===1?"hour":"hours"}`:`${L}m`,Ae=new Date(C).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${ge} (${Ae}).`}function Zr(n){if(n.error)return n.error;const h=n.buckets.map(C=>{const m=Math.max(0,Math.min(100,Math.round(C.remainingPercent))),L=gt(C.resetLabel);return`${C.label}: ${m}% left${L?` · ${L}`:""}`});return n.activity.length>0&&h.push(n.activity.map(Sn).join(" · ")),h.length>0?h.join(`
`):"No quota data available."}function ei(n){switch(n){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function ti(n){switch(n){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function ni(n){return n==="starting"||n==="awaiting_browser"||n==="awaiting_code"||n==="verifying"}function Ot(n){switch(n){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const ri=`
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
`,ii=$e.Plugin.define({icons:Vr,setup(n){n.add($e.Style,ri);const h=i.getOwner(),C=(t,r)=>i.runWithOwner(h,()=>n.dialogs.open(t,r)),m=()=>n.client.rpc(Zn),[L,re]=i.createSignal(void 0);let G=null,ge=0,Ae=0;const ke=new Map,Se=new Set,qe=new Set,ze=new Map,Ze=new Map,et=new Map,tt=new Map,fe=new Map,ht=new Map,vt=new Map,nt=new Set,oe=new Map,rt=new Map,bt=new Map,Le=new Set,xe=new Set,he=new Map,it=new Map,ve=new Map,pe=new Map,Y=(t,r)=>`${t}\0${r}`,Ee=t=>{const r=(Ze.get(t)??0)+1;return Ze.set(t,r),r},yt=(t,r)=>{const s=Y(t,r);let a=ke.get(s);return a||(a=i.createSignal(void 0),ke.set(s,a)),a},wt=t=>{let r=vt.get(t);return r||(r=i.createSignal(void 0),vt.set(t,r)),r},Ft=new Map,at=new Set,Ct=new Map,Nt=t=>{const r=(Ct.get(t)??0)+1;return Ct.set(t,r),r},ot=(t,r)=>{const s=Y(t,r);let a=Ft.get(s);return a||(a=i.createSignal([]),Ft.set(s,a)),a},Ut=(t,r,s,a=!1)=>{const o=Y(t,r);if(!t||!a&&at.has(o))return;at.add(o);const u=Nt(o);m().getActivity({sessionID:t,profileId:r},B(s)).then(p=>{!n.signal.aborted&&Ct.get(o)===u&&ot(t,r)[1](p.items)}).catch(()=>{at.delete(o)})},$t=t=>{let r=fe.get(t);return r||(r=i.createSignal(void 0),fe.set(t,r)),r},Wt=t=>{let r=ht.get(t);return r||(r=i.createSignal(!1),ht.set(t,r)),r},je=t=>{let r=rt.get(t);return r||(r=i.createSignal(void 0),rt.set(t,r)),r},kt=t=>{let r=bt.get(t);return r||(r=i.createSignal(!1),bt.set(t,r)),r},J=t=>{let r=it.get(t);return r||(r=i.createSignal(void 0),it.set(t,r)),r},Re=(t,r)=>{const[,s]=je(t);Le.add(t),he.delete(t),s(r)},st=t=>{for(const r of t)r.auth&&Re(r.id,r.auth)},Ht=t=>{Le.delete(t),he.delete(t),rt.get(t)?.[1](void 0),it.get(t)?.[1](void 0),fe.get(t)?.[1](void 0),vt.get(t)?.[1](void 0),nt.delete(t),pe.get(t)?.dismiss(),pe.delete(t);const r=`\0${t}`;for(const s of Se)s.endsWith(r)&&Se.delete(s);for(const s of ke.keys())s.endsWith(r)&&ke.get(s)?.[1](void 0)},B=t=>({...t?{location:{directory:t}}:{},signal:n.signal}),se=()=>{const t=n.sessions.current();if(!t)return;const r=t.directory??t.location?.directory;return{sessionID:t.id,directory:r}},St=()=>{const t=new Set,r=[],s=n.sessions.current()?.server;s&&(t.add(s.id),r.push(s));for(const a of n.servers.list()){if(t.has(a))continue;const o=n.servers.get(a);o?.builtin&&(t.add(a),r.push(o))}if(r.length===0)for(const a of n.servers.list()){const o=n.servers.get(a);if(o){r.push(o);break}}return r},lt=async t=>{const r=St(),s=n.sessions.current()?.location,a=[];t&&a.push({directory:t}),s&&s.directory!==t&&a.push(s),a.length===0&&a.push(void 0),await Promise.all(r.flatMap(o=>a.map(async u=>{try{o.data.location.provider.invalidate(u),o.data.location.model.invalidate(u),await Promise.all([o.data.location.provider.sync(u),o.data.location.model.sync(u)])}catch{}})))},be=(t,r=!1)=>{const s=i.untrack(L);if(!r&&s!==void 0)return Promise.resolve(s);if(n.signal.aborted)return Promise.resolve(void 0);if(!r&&G)return G;if(!r&&ge>0&&Date.now()-ge<Ye)return Promise.resolve(void 0);const a=++Ae,o=m().listProfiles({},B(t)).then(u=>n.signal.aborted||a!==Ae?i.untrack(L):(ge=0,re(u.profiles),st(u.profiles),u.profiles)).catch(()=>{a===Ae&&(ge=Date.now())}).finally(()=>{G===o&&(G=null)});return G=o,o},ct=t=>{if(!t)return!1;const r=L();return r===void 0?Hr(t):r.some(s=>s.id===t)},xt=t=>L()?.find(r=>r.id===t),X=(t,r)=>{if(r?.profileName)return r.profileName;const s=xt(t);return s?.name?s.name:Qr(t)},Be=(t,r,s,a)=>{const o=Y(t,r);if(a!==void 0){const p=et.get(o)??0;if(a<p)return;et.set(o,a)}else et.set(o,Ze.get(o)??0);const[,u]=yt(t,r);Se.add(o),ze.delete(o),u(s)},dt=(t,r,s,a=!1)=>{if(!t||!r||n.signal.aborted)return Promise.resolve();const o=Y(t,r);if(!a){if(Se.has(o)||qe.has(o))return Promise.resolve();const g=ze.get(o);if(g!==void 0&&Date.now()-g<Ye)return Promise.resolve()}const u=Ee(o);qe.add(o);const p=m().getState({sessionID:t,profileId:r},B(s)).then(g=>{n.signal.aborted||Be(t,r,g,u)}).catch(()=>{ze.set(o,Date.now())}).finally(()=>{qe.delete(o)});return tt.set(o,p),p.finally(()=>{tt.get(o)===p&&tt.delete(o)}),p},_e=(t,r,s=!1)=>{if(n.signal.aborted)return Promise.resolve(void 0);const a=t??"*";if(!s){if(t&&Le.has(t)||xe.has(a))return Promise.resolve(void 0);const o=he.get(a);if(o!==void 0&&Date.now()-o<Ye)return Promise.resolve(void 0)}return xe.add(a),t&&kt(t)[1](!0),m().getAuthStatus({...t?{profileId:t}:{},...s?{force:!0}:{}},B(r)).then(o=>{if(!n.signal.aborted){he.delete(a);for(const u of o.statuses)Re(u.profileId,u.auth);return o}}).catch(()=>{he.set(a,Date.now())}).finally(()=>{xe.delete(a),t&&kt(t)[1](!1)})},xn=(t,r,s)=>{if(!t||!r)return;const a=Y(t,r),o=!Se.has(a)&&!qe.has(a)&&(()=>{const p=ze.get(a);return p===void 0||Date.now()-p>=Ye})(),u=!Le.has(r)&&!xe.has(r)&&!xe.has("*")&&(()=>{const p=he.get(r);return p===void 0||Date.now()-p>=Ye})();nt.has(r)||(nt.add(r),queueMicrotask(()=>{m().getLiveQuota({profileId:r},B(s)).then(p=>{const[g,l]=wt(r);p.live&&p.live.windows.length>0&&(!g()||p.live.at>g().at)&&l(p.live)}).catch(()=>nt.delete(r))})),!(!o&&!u)&&queueMicrotask(()=>{i.untrack(()=>{be(s),o&&dt(t,r,s,!1),u&&_e(r,s,!1)})})},Te=(t,r,s=!1)=>{if(!t||n.signal.aborted)return Promise.resolve(void 0);const a=oe.get(t);if(a&&!s)return a;const[,o]=$t(t),[,u]=Wt(t);u(!0);const p=m().getUsage({profileId:t,force:s},B(r)).then(g=>{if(!n.signal.aborted)return oe.get(t)===p&&o(g),g}).catch(g=>{if(n.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return oe.get(t)===p&&o(l),l}).finally(()=>{oe.get(t)===p&&(oe.delete(t),u(!1))});return oe.set(t,p),p},Qt=async(t,r)=>{const s=se(),a=r??s?.directory,o=[_e(t,a,!0),be(a,!0),Te(t,a,!0)],u=new Set;s&&(u.add(s.sessionID),o.push(dt(s.sessionID,t,a,!0)));const p=`\0${t}`;for(const g of ke.keys()){if(!g.endsWith(p))continue;const l=g.slice(0,-p.length);!l||u.has(l)||(u.add(l),o.push(dt(l,t,a,!0)))}await Promise.all(o)},_t=async(t,r)=>{const s=n.screen.current();if(!s)return!1;const a=()=>{const o=s.composer.model(),u=n.sessions.current()?.server??St()[0],p=r?{directory:r}:n.sessions.current()?.location,l=(u?.data.location.model.list(p)??[]).filter(y=>y.providerID===t),_=[];o?.modelID&&l.some(y=>(y.modelID??y.id)===o.modelID)&&_.push(o.modelID);for(const y of l){const w=y.modelID??y.id;w&&!_.includes(w)&&_.push(w)}for(const y of["claude-opus-5-5","claude-sonnet-5-5"])_.includes(y)||_.push(y);for(const y of _)if(s.composer.setModel({providerID:t,modelID:y}))return!0;return!1};return a()?!0:(await lt(r),a())},Gt=async(t,r)=>{const[s,a]=J(t),o=i.untrack(s);o&&a({...o,cancelling:!0});try{await m().cancelLogin({profileId:t},B(r))}catch(u){n.toast.show({title:"Failed to cancel sign-in",description:U(u),variant:"error"})}finally{const u=i.untrack(s);u&&u.cancelling&&a({...u,cancelling:!1})}},_n=async(t,r,s)=>{const a=r.trim();if(!a)return!1;const[o,u]=J(t),p=i.untrack(o);p&&u({...p,submittingCode:!0});try{const g=await m().submitLoginCode({profileId:t,code:a},B(s));if(!g.submitted){const l=i.untrack(o);l&&u({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const l=i.untrack(o);return l&&u({...l,submittingCode:!1,message:U(g)}),!1}finally{const g=i.untrack(o);g&&g.submittingCode&&u({...g,submittingCode:!1})}},Pn=t=>{const[r,s]=J(t),a=i.untrack(r);a&&!a.active&&s(void 0)},Oe=(t,r,s)=>{if(n.signal.aborted)return Promise.resolve(void 0);const a=ve.get(t);if(a)return a;const o=X(t,void 0),[,u]=J(t);u({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),pe.get(t)?.dismiss();const p=n.toast.show({title:`Signing in to ${o}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{Gt(t,r)}}]});pe.set(t,p);const g=m().loginProfile({profileId:t},B(r)).then(async l=>{if(!n.signal.aborted){if(Re(l.profileId,l.auth),u({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Qt(l.profileId,r),n.signal.aborted)return l;n.toast.show({title:`${X(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?n.toast.show({title:`${X(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?n.toast.show({title:`${X(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):n.toast.show({title:l.status==="timeout"?`${X(l.profileId,void 0)} sign-in timed out`:`${X(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(n.signal.aborted)return;const _=U(l);u({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:_,submittingCode:!1,cancelling:!1}),n.toast.show({title:`${o} sign-in failed`,description:_,variant:"error"})}).finally(()=>{ve.get(t)===g&&ve.delete(t),pe.get(t)===p&&pe.delete(t),p.dismiss()});return ve.set(t,g),g},Kt=[],Pe=m().events;Pe?.on&&Kt.push(Pe.on("profilesChanged",t=>{const r=t?.data;r&&(ge=0,re(r.profiles),st(r.profiles),r.reason==="removed"&&Ht(r.profileId),lt(se()?.directory))},{signal:n.signal}),Pe.on("loginProgress",t=>{const r=t?.data;if(!r)return;const[s,a]=J(r.profileId),o=i.untrack(s),u=ni(r.phase),p=r.authUrl??(r.phase==="awaiting_browser"||r.phase==="awaiting_code"||r.phase==="verifying"?o?.authUrl??null:null);a({profileId:r.profileId,active:u,phase:r.phase,authUrl:p,commandHint:r.commandHint??(r.phase==="tty_required"?o?.commandHint??null:null),message:r.message,submittingCode:u?o?.submittingCode??!1:!1,cancelling:u?o?.cancelling??!1:!1}),r.phase==="authenticated"&&!ve.has(r.profileId)&&Qt(r.profileId,se()?.directory)},{signal:n.signal}),Pe.on("authChanged",t=>{const r=t?.data;r&&(Re(r.profileId,r.auth),r.auth.status==="authenticated"&&!ve.has(r.profileId)&&fe.get(r.profileId)?.[0]()?.error&&Te(r.profileId,se()?.directory,!0))},{signal:n.signal}),Pe.on("activityChanged",t=>{const r=t?.data;if(!r?.sessionID||!r.profileId||!Array.isArray(r.items))return;const s=Y(r.sessionID,r.profileId);at.add(s),Nt(s),ot(r.sessionID,r.profileId)[1](r.items)},{signal:n.signal}),Pe.on("usageChanged",t=>{const r=t?.data?.profileId,s=t?.data?.live;if(r&&s&&s.windows.length>0){const[a,o]=wt(r);(!a()||s.at>=a().at)&&o(s)}!r||!fe.has(r)||oe.has(r)||m().getUsage({profileId:r,cachedOnly:!0},B(se()?.directory)).then(a=>{if(n.signal.aborted||a.error||a.buckets.length===0||oe.has(r))return;const o=fe.get(r);!o||a.fetchedAt<(o[0]()?.fetchedAt??0)||o[1](a)}).catch(()=>{})},{signal:n.signal})),queueMicrotask(()=>{be(),Pt()});const[Fe,Vt]=i.createSignal(void 0);function Pt(t){return m().getChatDefaults({},B(t)).then(r=>{n.signal.aborted||Vt(r)}).catch(()=>{})}function In(t){const[r,s]=i.createSignal(void 0),[a,o]=i.createSignal(!1),[u,p]=i.createSignal(null),g=`clm-defaults-${Math.random().toString(36).slice(2,8)}`,l=()=>{p(null),m().getChatDefaults({},B(t.directory)).then(y=>{n.signal.aborted||s(y)}).catch(y=>{n.signal.aborted||p(U(y))})};l();const _=async y=>{if(!a()){o(!0);try{const w=await m().setChatDefaults(y,B(t.directory));n.signal.aborted||(s(w),Vt(w))}catch(w){n.toast.show({title:"Couldn't save the settings",description:U(w),variant:"error"})}finally{o(!1)}}};return(()=>{var y=er();return y.firstChild,e.insert(y,e.createComponent(i.Show,{get when(){return r()},get fallback(){return e.createComponent(i.Show,{get when(){return u()},get fallback(){return(()=>{var w=tr(),S=w.firstChild;return e.insert(w,e.createComponent(n.ui.Loader,{size:"small"}),S),w})()},children:w=>(()=>{var S=nr(),b=S.firstChild;return b.firstChild,e.insert(b,w,null),e.insert(S,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",onClick:l,children:"Retry"}),null),S})()})},children:w=>[(()=>{var S=Bt();return e.insert(S,e.createComponent(n.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return w().codeMode},onChange:b=>{_({codeMode:b})},get disabled(){return a()}})),S})(),rr(),(()=>{var S=ir(),b=S.firstChild;return e.setAttribute(b,"id",`${g}-mode`),S})(),(()=>{var S=ar();return e.setAttribute(S,"aria-labelledby",`${g}-mode`),e.insert(S,e.createComponent(i.For,{each:mt,children:b=>(()=>{var v=un(),d=v.firstChild;return v.$$click=()=>{_({mode:b.id})},e.insert(d,()=>b.label),e.insert(v,e.createComponent(i.Show,{get when(){return w().mode===b.id},get children(){var f=dn();return e.insert(f,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),f}}),null),e.effect(f=>{var $=w().mode===b.id,j=a(),q=b.detail;return $!==f.e&&e.setAttribute(v,"aria-pressed",f.e=$),j!==f.t&&(v.disabled=f.t=j),q!==f.a&&e.setAttribute(v,"title",f.a=q),f},{e:void 0,t:void 0,a:void 0}),v})()})),S})(),or(),(()=>{var S=Bt();return e.insert(S,e.createComponent(n.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return w().remember},onChange:b=>{_({remember:b})},get disabled(){return a()}})),S})(),sr()]}),null),y})()}function It(t){const[r,s]=i.createSignal(""),[a,o]=i.createSignal(null);let u;i.onCleanup(()=>{u!==void 0&&clearTimeout(u)});const p=()=>je(t.profileId)[0](),g=()=>kt(t.profileId)[0](),l=()=>J(t.profileId)[0](),_=()=>{const v=p()?.status;return v==="unauthenticated"||v==="expired"},y=()=>{const v=l();return v?.active||v&&(v.phase==="tty_required"||v.phase==="error"||v.phase==="timeout")?!0:_()||!!(t.showWhenHealthy&&p()?.status==="authenticated")},w=async(v,d)=>{try{await n.system.copy(v),o(d),u!==void 0&&clearTimeout(u),u=setTimeout(()=>{u=void 0,!n.signal.aborted&&a()===d&&o(null)},1800)}catch(f){n.toast.show({title:"Copy failed",description:U(f),variant:"error"})}},S=async()=>{const v=r().trim();if(!v)return;await _n(t.profileId,v,t.directory)&&s("")},b=()=>{const v=l();return v?.active?"info":v?.phase==="error"||v?.phase==="timeout"?"danger":v?.phase==="tty_required"||_()?"warning":"neutral"};return e.createComponent(i.Show,{get when(){return y()},get children(){var v=cr();return e.insert(v,e.createComponent(i.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(i.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(i.Show,{get when(){return _()},get fallback(){return e.createComponent(i.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,j=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),e.insert(j,(()=>{var q=e.memo(()=>!!p()?.accountEmail);return()=>q()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),d})()},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,j=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(j,()=>Ot(l().phase)),e.insert($,e.createComponent(i.Show,{get when(){return l()?.message},get children(){var q=Tt();return e.insert(q,()=>l().message),q}}),null),d})(),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Oe(t.profileId,t.directory)},children:"Try again"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>Pn(t.profileId),children:"Dismiss"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,j=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert($,e.createComponent(i.Show,{get when(){return l()?.message??p()?.message},children:q=>(()=>{var T=Tt();return e.insert(T,q),T})()}),null),d})(),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Oe(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{_e(t.profileId,t.directory,!0)},children:"Recheck"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,j=$.firstChild;return e.insert(f,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),d})(),e.createComponent(i.Show,{get when(){return l()?.commandHint},children:d=>(()=>{var f=dr(),$=f.firstChild;return e.insert($,d),e.insert(f,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{w(d(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),f})()}),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{_e(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Oe(t.profileId,t.directory)},children:"Retry"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),f=d.firstChild,$=f.nextSibling,j=$.firstChild;return e.insert(f,e.createComponent(n.ui.Loader,{size:"small"})),e.insert(j,()=>Ot(l().phase)),e.insert($,e.createComponent(i.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Ot(l().phase)},get children(){var q=Tt();return e.insert(q,()=>l().message),q}}),null),d})(),e.createComponent(i.Show,{get when(){return l()?.authUrl},children:d=>(()=>{var f=Ve();return e.insert(f,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>n.system.openExternal(d()),children:"Open link"}),null),e.insert(f,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{w(d(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),f})()}),e.createComponent(i.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var d=lr();return e.insert(d,e.createComponent(n.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return r()},onInput:s,onSubmit:()=>{S()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!r().trim()},onClick:()=>{S()},children:"Submit"}),null),d}}),(()=>{var d=Ve();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{Gt(t.profileId,t.directory)},children:"Cancel"})),d})()]}})),e.effect(d=>{var f=b(),$=_()||l()?.phase==="error"?"alert":void 0;return f!==d.e&&e.setAttribute(v,"data-tone",d.e=f),$!==d.t&&e.setAttribute(v,"role",d.t=$),d},{e:void 0,t:void 0}),v}})}function Dn(t,r){C(s=>{const[a,o]=i.createSignal(!1),[u,p]=i.createSignal(!1),[g,l]=i.createSignal(null),_=async()=>{if(!u()){l(null),p(!0);try{const y=await m().removeProfile({profileId:t.id,deleteConfigDir:a()},B(r));re(y.profiles),st(y.profiles),Ht(y.removedId),await lt(r),n.screen.current()?.composer.model()?.providerID===y.removedId&&y.profiles.length>0&&await _t(y.profiles[0].id,r),n.toast.show({title:`Removed ${t.name}`,description:y.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),s.close()}catch(y){l(U(y))}finally{p(!1)}}};return e.createComponent(n.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var y=pt();return e.insert(y,e.createComponent(n.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return u()},get onClick(){return s.close},children:"Cancel"}),null),e.insert(y,e.createComponent(n.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return u()},onClick:()=>{_()},children:"Remove profile"}),null),y})()},get children(){var y=pr(),w=y.firstChild,S=w.nextSibling;return e.insert(w,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(S,e.createComponent(n.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return a()},onChange:o,get disabled(){return u()}})),e.insert(y,e.createComponent(i.Show,{get when(){return a()},get children(){var b=ur(),v=b.firstChild,d=v.nextSibling,f=d.firstChild,$=f.nextSibling;return e.insert(v,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert($,()=>t.configDir),b}}),null),e.insert(y,e.createComponent(i.Show,{get when(){return g()},children:b=>(()=>{var v=pn(),d=v.firstChild,f=d.nextSibling;return e.insert(d,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(f,b),v})()}),null),y}})})}function Dt(t){const s=se()?.directory;be(s),C(a=>{const o=t?.trim()??"",[u,p]=i.createSignal(o),[g,l]=i.createSignal(o?bn(o):""),[_,y]=i.createSignal(!1),[w,S]=i.createSignal(""),[b,v]=i.createSignal(!0),[d,f]=i.createSignal(!0),[$,j]=i.createSignal(!1),[q,T]=i.createSignal(null),[H,Ne]=i.createSignal(null),[z,Z]=i.createSignal(!1),le=i.createMemo(()=>{const P=new Set,k=new Set((L()??[]).map(I=>I.id)),D=s?{directory:s}:n.sessions.current()?.location;for(const I of St()){const K=I.data.location.provider.list(D)??[];for(const te of K)k.has(te.id)||P.add(te.id)}return P}),ee=i.createMemo(()=>{const P=g().trim(),k=u().trim().length>0;return!P&&!k&&!_()?null:yn(P,L()??[],le())}),ce=i.createMemo(()=>{const P=w().trim();return P||wn(g(),L()??[],n.desktop?.os)}),de=()=>!$()&&u().trim().length>0&&yn(g(),L()??[],le())===null;i.createEffect(()=>{if(!z())return;const P=H();if(!P)return;const k=J(P.id)[0]();k&&!k.active&&k.phase==="authenticated"&&(Z(!1),a.close())});const Ie=P=>{p(P),T(null),_()||l(bn(P))},me=P=>{y(!0),l(P.toLowerCase()),T(null)},ye=async()=>{if(n.desktop)try{const k=(await n.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];k&&(S(k),T(null))}catch(P){T(U(P))}},ue=async()=>{if(!de())return;const P=u().trim(),k=g().trim(),D=w().trim();T(null),j(!0);try{const I=await m().addProfile({name:P,id:k,...D?{configDir:D}:{}},B(s));re(I.profiles),st(I.profiles),Re(I.profile.id,I.auth),await lt(s),d()&&await _t(I.profile.id,s),n.toast.show({title:`Added ${I.profile.name}`,description:I.profile.configDir,variant:"success"}),b()&&I.auth.status!=="authenticated"?(Ne(I.profile),Z(!0),Oe(I.profile.id,s)):a.close()}catch(I){T(U(I))}finally{j(!1)}};return e.createComponent(n.ui.Dialog,{get title(){return e.memo(()=>!!H())()?`Sign in to ${H().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!H())()?`Profile "${H().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(i.Show,{get when(){return!H()},get fallback(){return(()=>{var P=pt();return e.insert(P,e.createComponent(n.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const k=H()?.id;return k&&J(k)[0]()?.active?"Skip for now":"Done"})()}})),P})()},get children(){var P=pt();return e.insert(P,e.createComponent(n.ui.Button,{variant:"neutral",get disabled(){return $()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(P,e.createComponent(n.ui.Button,{variant:"contrast",icon:"plus",get busy(){return $()},get disabled(){return!de()},onClick:()=>{ue()},children:"Add profile"}),null),P}})},get children(){var P=mn();return e.insert(P,e.createComponent(i.Show,{get when(){return H()},get fallback(){return[(()=>{var k=mr();return k.firstChild,e.insert(k,e.createComponent(n.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return u()},onInput:Ie,onSubmit:()=>{ue()},get disabled(){return $()},autofocus:!0}),null),k})(),(()=>{var k=gr();return k.firstChild,e.insert(k,e.createComponent(n.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:me,onSubmit:()=>{ue()},get disabled(){return $()},get invalid(){return!!ee()}}),null),e.insert(k,e.createComponent(i.Show,{get when(){return ee()},get fallback(){return hr()},children:D=>(()=>{var I=vr();return e.insert(I,D),I})()}),null),k})(),(()=>{var k=fr(),D=k.firstChild,I=D.nextSibling,K=I.firstChild,te=I.nextSibling,Mt=te.firstChild,At=Mt.nextSibling;return e.insert(K,e.createComponent(n.ui.TextInput,{label:"Config Folder",get placeholder(){return wn(g(),L()??[],n.desktop?.os)},get value(){return w()},onInput:Ue=>{S(Ue),T(null)},get disabled(){return $()}})),e.insert(I,e.createComponent(i.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return $()},onClick:()=>{ye()},children:"Browse"})}}),null),e.insert(At,ce),k})(),(()=>{var k=Bt();return e.insert(k,e.createComponent(n.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return b()},onChange:v,get disabled(){return $()}}),null),e.insert(k,e.createComponent(n.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return d()},onChange:f,get disabled(){return $()}}),null),k})(),e.createComponent(i.Show,{get when(){return q()},children:k=>(()=>{var D=pn(),I=D.firstChild,K=I.nextSibling;return e.insert(I,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(K,k),D})()})]},children:k=>[(()=>{var D=br(),I=D.firstChild,K=I.firstChild,te=K.nextSibling;return e.insert(K,()=>k().name),e.insert(te,()=>k().id),D})(),(()=>{var D=yr();return e.insert(D,()=>k().configDir),D})(),e.createComponent(It,{get profileId(){return k().id},directory:s,showWhenHealthy:!0})]})),P}})})}function Yt(){const r=se()?.directory;C(s=>{const[a,o]=i.createSignal(!1),[u,p]=i.createSignal(null),g=async w=>{o(!0);try{await be(r,!0),await _e(void 0,r,w)}finally{o(!1)}};queueMicrotask(()=>{g(!1)});const l=()=>n.screen.current()?.composer.model()?.providerID,_=async w=>{if(!u()){p(w);try{await _t(w,r)||n.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},y=async w=>{if(n.desktop)try{await n.desktop.reveal(w)||n.toast.show({title:"Profile folder does not exist on disk yet",description:w,variant:"default"})}catch(S){n.toast.show({title:"Could not reveal folder",description:U(S),variant:"error"})}};return e.createComponent(n.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var w=pt();return e.insert(w,e.createComponent(n.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(w,e.createComponent(n.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{s.close(),Dt()},children:"Add profile"}),null),e.insert(w,e.createComponent(n.ui.Button,{variant:"contrast",get onClick(){return s.close},children:"Done"}),null),w})()},get children(){var w=mn();return e.insert(w,e.createComponent(i.Show,{get when(){return L()!==void 0},get fallback(){return(()=>{var S=Cr(),b=S.firstChild;return e.insert(S,e.createComponent(n.ui.Loader,{size:"small"}),b),S})()},get children(){return e.createComponent(i.Show,{get when(){return(L()??[]).length>0},get fallback(){return $r()},get children(){var S=wr();return e.insert(S,e.createComponent(i.For,{get each(){return(L()??[]).map(b=>b.id)},children:b=>{const v=()=>xt(b),d=()=>je(b)[0]()??v()?.auth,f=()=>J(b)[0](),$=()=>ei(d()?.status),j=()=>ti(v()?.source),q=()=>l()===b,T=()=>v()?.source==="config",H=()=>T()||v()?.removable===!1,Ne=()=>{const z=f();return z?z.active||z.phase==="tty_required"||z.phase==="error"||z.phase==="timeout":!1};return e.createComponent(i.Show,{get when(){return v()},children:z=>(()=>{var Z=kr(),le=Z.firstChild,ee=le.firstChild,ce=ee.firstChild,de=ce.firstChild,Ie=de.nextSibling,me=Ie.nextSibling,ye=me.nextSibling,ue=ce.nextSibling,P=ue.firstChild,k=ee.nextSibling;return e.insert(de,()=>z().name),e.insert(Ie,()=>z().id),e.insert(me,()=>$().label),e.insert(ce,e.createComponent(i.Show,{get when(){return j()},children:D=>(()=>{var I=fn();return e.insert(I,D),I})()}),ye),e.insert(ye,()=>Cn(z().autoCompactWindow)),e.insert(ee,e.createComponent(i.Show,{get when(){return d()?.accountEmail||d()?.subscriptionType},get children(){var D=gn();return e.insert(D,()=>[d()?.accountEmail,d()?.subscriptionType].filter(Boolean).join(" · ")),D}}),ue),e.insert(P,()=>z().configDir),e.insert(ue,e.createComponent(i.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(n.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${z().name}`},size:"small",variant:"ghost-muted",onClick:()=>{y(z().configDir)}})}})}}),null),e.insert(k,e.createComponent(n.ui.Button,{size:"small",get variant(){return q()?"neutral":"contrast"},get icon(){return q()?"check-small":void 0},get busy(){return u()===z().id},get disabled(){return q()||!n.screen.current()},onClick:()=>{_(z().id)},get children(){return q()?"In use":"Use"}}),null),e.insert(k,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!f()?.active},onClick:()=>{Oe(z().id,r)},get children(){return d()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(k,e.createComponent(n.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return H()},onClick:()=>Dn(z(),r),children:"Remove"}),null),e.insert(Z,e.createComponent(i.Show,{get when(){return H()},get children(){var D=gn();return e.insert(D,()=>T()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),D}}),null),e.insert(Z,e.createComponent(i.Show,{get when(){return Ne()},get children(){return e.createComponent(It,{get profileId(){return z().id},directory:r})}}),null),e.effect(D=>{var I=q()?"true":"false",K=$().tone,te=z().configDir;return I!==D.e&&e.setAttribute(Z,"data-active",D.e=I),K!==D.t&&e.setAttribute(me,"data-tone",D.t=K),te!==D.a&&e.setAttribute(P,"title",D.a=te),D},{e:void 0,t:void 0,a:void 0}),Z})()})}})),S}})}}),null),e.insert(w,e.createComponent(In,{directory:r}),null),w}})})}function Mn(t){const r=i.createUniqueId(),[s,a]=i.createSignal(null),[o,u]=i.createSignal(null),[p,g]=i.createSignal(!1),[l,_]=i.createSignal(null),[y,w]=i.createSignal(Date.now());let S=i.untrack(()=>{const c=t.screen.composer.model()?.providerID;return ct(c)?c:""});const b=()=>{const c=t.screen.composer.model()?.providerID;return ct(c)?(S=c,c):S},v=()=>t.session.id,d=()=>t.session.directory,f=()=>{const c=b();return c?ot(v(),c)[0]():[]},[$,j]=i.createSignal(Date.now());i.createEffect(()=>{const c=b(),M=v(),R=d();c&&i.untrack(()=>Ut(M,c,R,!0))});const q=i.createMemo(()=>[...f()].sort((c,M)=>+(c.kind==="task")-+(M.kind==="task"))),[T,H]=i.createSignal(!1),Ne=i.createMemo(()=>f().length>0&&T());i.createEffect(()=>{if(!Ne())return;j(Date.now());const c=setInterval(()=>j(Date.now()),1e3);i.onCleanup(()=>clearInterval(c))});const z=()=>{const c=b();return c?yt(v(),c)[0]():void 0},Z=()=>{const c=b();return c?$t(c)[0]():void 0},le=()=>{const c=b();return c?Wt(c)[0]():!1},ee=()=>{const c=b();return c?je(c)[0]():void 0},ce=()=>{const c=b();return c?J(c)[0]():void 0};i.createEffect(()=>{const c=v(),M=b(),R=d();M&&i.untrack(()=>{be(R),dt(c,M,R,!0),_e(M,R,!1),Te(M,R,!1).then(()=>{n.signal.aborted||w(Date.now())})})});const de=()=>z()?.mode??Fe()?.mode??"auto",Ie=()=>mt.find(c=>c.id===de())??mt[1],me=()=>{const c=b();return c?xt(c):void 0},ye=()=>{const c=b();return c?X(c,z()):"Claude"},ue=()=>Cn(z()?.autoCompactWindow??me()?.autoCompactWindow),P=()=>{const c=ee()?.status;return c==="unauthenticated"||c==="expired"},k=()=>{const c=z();return c?.busy?"busy":ce()?.active||P()?"warning":c?.lastError?"error":c?.connected?"connected":"idle"},D=()=>{const c=z();return c?.busy?"Running":ce()?.active?"Signing in":P()?"Sign in required":c?.lastError?"Error":c?.connected?"Connected":"Standby"},I=()=>{const c=me()?.configDir,M=ee()?.accountEmail;return`${ye()} — ${D()}${M?` · ${M}`:""}${c?` (${c})`:""}`},K=()=>l()??z()?.lastError??null,te=()=>P()||ce()?.active?null:Xr(Z()?.credentialExpiresAt??ee()?.credentialExpiresAt,y()),Mt=async c=>{const M=b();if(!M||s()!==null||de()===c)return;const R=v(),ie=d();_(null),a(c);const we=Y(R,M),ne=Ee(we);try{const ae=await m().setMode({sessionID:R,profileId:M,mode:c},B(ie));Be(R,M,ae,ne),Fe()?.remember&&Pt(ie)}catch(ae){_(U(ae))}finally{a(null)}},At=()=>z()?.chrome??!1,Ue=()=>z()?.codeModeEnabled??Fe()?.codeMode??!0,Xt=()=>z()?.relayedToolCount??0,qn=async c=>{const M=b();if(!M||o()!==null||Ue()===c)return;const R=v(),ie=d();_(null),u(c);const we=Y(R,M),ne=Ee(we);try{const ae=await m().setCodeMode({sessionID:R,profileId:M,enabled:c},B(ie));Be(R,M,ae,ne),Fe()?.remember&&Pt(ie)}catch(ae){_(U(ae))}finally{u(null)}},zn=async()=>{const c=b();if(!c||p())return;const M=v(),R=d();_(null),g(!0);const ie=Y(M,c),we=Ee(ie);try{const ne=await m().resetSession({sessionID:M,profileId:c},B(R));Be(M,c,ne,we),n.toast.show({title:`${X(c,ne)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(ne){_(U(ne))}finally{g(!1)}},Ln=async c=>{const M=b();if(M){_(null);try{await m().stopBackgroundTask({sessionID:v(),profileId:M,taskId:c},B(d()))}catch(R){_(U(R))}}},En=async c=>{const M=b();if(M){_(null);try{await m().backgroundTask({sessionID:v(),profileId:M,taskId:c},B(d()))}catch(R){_(U(R))}}},jn=()=>{const c=b();!c||le()||Te(c,d(),!0).then(()=>{n.signal.aborted||w(Date.now())})},Zt=`${r}-mode`,en=`${r}-mode-hint`,Rn=`${r}-codemode-hint`;return(()=>{var c=Pr(),M=c.firstChild,R=M.firstChild,ie=R.firstChild,we=ie.nextSibling,ne=R.nextSibling,ae=ne.firstChild,We=M.nextSibling,tn=We.firstChild,Bn=tn.firstChild,qt=tn.nextSibling,nn=qt.nextSibling,zt=We.nextSibling,rn=zt.firstChild,Tn=rn.nextSibling,Lt=zt.nextSibling,an=Lt.firstChild,On=an.firstChild,ut=On.nextSibling,Fn=ut.firstChild,Nn=an.nextSibling,on=Lt.nextSibling,Et=on.firstChild;return e.insert(we,ye),e.insert(ne,e.createComponent(i.Show,{get when(){return ee()?.subscriptionType},children:x=>(()=>{var A=fn();return e.insert(A,x),A})()}),ae),e.insert(ae,ue),e.insert(c,e.createComponent(i.Show,{get when(){return b()},children:x=>e.createComponent(It,{get profileId(){return x()},get directory(){return d()}})}),We),e.insert(c,e.createComponent(i.Show,{get when(){return K()},children:x=>(()=>{var A=Ir(),N=A.firstChild,O=N.nextSibling;return e.insert(N,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(O,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),We),e.insert(c,e.createComponent(i.Show,{get when(){return te()},children:x=>(()=>{var A=Dr(),N=A.firstChild,O=N.nextSibling;return e.insert(N,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(O,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),We),e.setAttribute(Bn,"id",Zt),e.setAttribute(qt,"aria-labelledby",Zt),e.insert(qt,e.createComponent(i.For,{each:mt,children:x=>{const A=()=>de()===x.id,N=()=>s()===x.id;return(()=>{var O=un(),De=O.firstChild;return O.$$click=()=>{Mt(x.id)},e.setAttribute(O,"aria-describedby",en),e.insert(De,()=>x.label),e.insert(O,e.createComponent(i.Show,{get when(){return!N()},get fallback(){return e.createComponent(n.ui.Loader,{size:"small"})},get children(){return e.createComponent(i.Show,{get when(){return A()},get children(){var F=dn();return e.insert(F,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),F}})}}),null),e.effect(F=>{var E=A(),V=s()!==null;return E!==F.e&&e.setAttribute(O,"aria-pressed",F.e=E),V!==F.t&&(O.disabled=F.t=V),F},{e:void 0,t:void 0}),O})()}})),e.setAttribute(nn,"id",en),e.insert(nn,()=>Ie().detail),e.insert(rn,e.createComponent(n.ui.Switch,{get label(){return e.memo(()=>!!(Xt()>0&&Ue()))()?`OpenCode tools (${Xt()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return Ue()},onChange:x=>{qn(x)},get disabled(){return o()!==null}})),e.setAttribute(Tn,"id",Rn),e.insert(zt,e.createComponent(i.Show,{get when(){return At()},get children(){var x=Sr(),A=x.firstChild;return e.insert(x,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"}),A),x}}),null),e.insert(c,e.createComponent(i.Show,{get when(){return f().length>0},get children(){var x=_r(),A=x.firstChild,N=A.firstChild,O=N.firstChild,De=N.nextSibling;return A.$$click=()=>H(!T()),e.insert(De,()=>Nr(f())),e.insert(x,e.createComponent(i.Show,{get when(){return T()},get children(){var F=xr();return e.insert(F,e.createComponent(i.For,{get each(){return q()},children:E=>(()=>{var V=qr(),Ce=V.firstChild,Me=Ce.firstChild,He=Me.nextSibling;return e.insert(Ce,e.createComponent(n.ui.Loader,{size:"small"}),Me),e.insert(Me,(()=>{var W=e.memo(()=>E.kind==="task");return()=>W()?E.description??"Background task":E.label})()),e.insert(He,()=>Wr($()-E.startedAt),null),e.insert(He,(()=>{var W=e.memo(()=>E.tools>0);return()=>W()?` · ${E.tools} ${E.tools===1?"tool":"tools"}`:""})(),null),e.insert(Ce,e.createComponent(i.Show,{get when(){return E.backgroundable},get children(){var W=Mr();return W.$$click=()=>{En(E.id)},e.effect(()=>e.setAttribute(W,"title",E.kind==="task"?"Move this command to the background: Claude is free again and the command keeps running":"Move this subagent to the background: Claude is free again and the subagent keeps working")),W}}),null),e.insert(Ce,e.createComponent(i.Show,{get when(){return E.stoppable},get children(){var W=Ar();return W.$$click=()=>{Ln(E.id)},e.effect(()=>e.setAttribute(W,"title",E.kind==="task"?"Stop this command":"Stop this subagent")),W}}),null),e.insert(V,e.createComponent(i.Show,{get when(){return E.lastAction},children:W=>(()=>{var jt=zr();return e.insert(jt,W),e.effect(()=>e.setAttribute(jt,"title",W())),jt})()}),null),e.effect(()=>e.setAttribute(Me,"title",E.description??E.label)),V})()})),F}}),null),e.effect(F=>{var E=T(),V=T();return E!==F.e&&e.setAttribute(A,"aria-expanded",F.e=E),V!==F.t&&e.setAttribute(O,"data-open",F.t=V),F},{e:void 0,t:void 0}),x}}),Lt),ut.$$click=jn,e.insert(ut,e.createComponent(i.Show,{get when(){return le()},get fallback(){return e.createComponent(n.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(n.ui.Loader,{size:"small"})}}),Fn),e.insert(Nn,e.createComponent(i.Show,{get when(){return Z()},get fallback(){return(()=>{var x=hn();return e.insert(x,()=>le()?"Loading quota...":"Click Refresh to load quota."),x})()},children:x=>e.createComponent(i.Show,{get when(){return e.memo(()=>!x().error)()&&x().buckets.length>0},get fallback(){return(()=>{var A=hn();return e.insert(A,()=>x().error??"No quota data available."),A})()},get children(){return[e.createComponent(i.For,{get each(){return x().buckets},children:A=>{const N=Math.max(0,Math.min(100,Math.round(A.usedPercent))),O=Jr(N),De=gt(A.resetLabel);return(()=>{var F=jr(),E=F.firstChild,V=E.firstChild,Ce=V.firstChild,Me=E.nextSibling,He=Me.firstChild;return e.insert(V,()=>A.label,Ce),e.insert(Ce,`${N}% used`),e.insert(E,e.createComponent(i.Show,{when:De,get children(){var W=Er();return e.insert(W,De),W}}),null),e.setAttribute(He,"data-tone",O),e.setStyleProperty(He,"width",`${N}%`),F})()}}),e.createComponent(i.Show,{get when(){return x().activity.length>0},get children(){var A=Lr();return e.insert(A,e.createComponent(i.For,{get each(){return x().activity},children:N=>(()=>{var O=Rr();return e.insert(O,()=>Sn(N)),O})()})),A}})]}})})),e.insert(on,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{zn()},children:"Reset session"}),Et),e.insert(Et,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),Dt()},children:"Add profile"}),null),e.insert(Et,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),Yt()},children:"Manage"}),null),e.effect(x=>{var A=I(),N=k(),O=le();return A!==x.e&&e.setAttribute(M,"title",x.e=A),N!==x.t&&e.setAttribute(ie,"data-state",x.t=N),O!==x.a&&(ut.disabled=x.a=O),x},{e:void 0,t:void 0,a:void 0}),c})()}const An=t=>{const[r]=i.untrack(()=>wt(t)),[s]=i.untrack(()=>$t(t)),a=r(),o=s(),u=!!(a&&a.windows.length>0);if(o&&!o.error&&o.buckets.length>0&&(!u||o.fetchedAt>=a.at))return{percent:Math.max(...o.buckets.map(p=>p.usedPercent)),lines:o.buckets.map(p=>{const g=gt(p.resetLabel);return`${p.label}: ${Math.round(p.usedPercent)}% used${g?`, ${g}`:""}`})};if(a&&a.windows.length>0)return{percent:Math.max(...a.windows.map(p=>p.usedPercent)),lines:a.windows.map(p=>{const g=Yr[p.name]??p.name.replace(/_/g," "),l=p.resetLabel?gt(p.resetLabel):"";return`${g}: ${p.usedPercent}% used${l?`, ${l}`:""}`})}};n.add($e.ComposerPill,{id:"controls",order:1e3,show(t){const r=t.screen.composer.model()?.providerID;if(!ct(r))return;const s=t.session.id,a=t.session.directory,[o]=i.untrack(()=>yt(s,r)),[u]=i.untrack(()=>je(r)),[p]=i.untrack(()=>J(r));xn(s,r,a);const g=o(),l=u(),_=p(),y=g?.mode??Fe()?.mode??"auto",w=X(r,g),S=l?.status==="unauthenticated"||l?.status==="expired",[b]=i.untrack(()=>ot(s,r));i.untrack(()=>Ut(s,r,a));const v=Ur(b()),d=v?`${v} · ${vn[y]}`:vn[y];let f,$="Standby";g?.busy?(f="success",$="Running"):_?.active?(f="warning",$="Signing in..."):S?(f="warning",$="Sign in required"):g?.lastError?(f="danger",$="Error"):g?.connected&&(f="success",$="Connected");const j=`${w} — ${$}`,q=An(r);if(!q)return{icon:"brain",label:d,title:j,tone:f};const T=Math.min(100,Math.max(0,Math.round(q.percent/Xe)*Xe)),H=q.percent>=90?"danger":q.percent>=75?"warning":void 0;return{icon:n.icons[`quota${T}`]??"brain",label:q.percent>=75?`${Math.round(q.percent)}% · ${d}`:d,title:`${j}
${q.lines.join(`
`)}`,tone:H??f}},menu:t=>Mn(t)});const Jt=async t=>{const r=n.screen.current()?.composer.model()?.providerID;if(ct(r))return r;const s=await be(t)??L()??[];if(s.length!==0)return s.length===1?s[0].id:i.runWithOwner(h,()=>n.dialogs.select({title:"Claude Multiuser: Select Profile",options:s.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return n.add($e.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const r=typeof t=="string"?t.trim():"";Dt(r||void 0)}})),n.add($e.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{Yt()}})),n.add($e.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=se();if(!t){n.toast.show({title:"No active session to reset",variant:"default"});return}const r=await Jt(t.directory);if(!r)return;const s=Y(t.sessionID,r),a=Ee(s);try{const o=await m().resetSession({sessionID:t.sessionID,profileId:r},B(t.directory));Be(t.sessionID,r,o,a),n.toast.show({title:`${X(r,o)} session reset`,variant:"success"})}catch(o){n.toast.show({title:"Failed to reset Claude session",description:U(o),variant:"error"})}}})),n.add($e.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=se(),r=await Jt(t?.directory);if(!r){n.toast.show({title:"No Claude profile selected",variant:"default"});return}const s=X(r,void 0),a=n.toast.show({title:`Fetching ${s} quota...`,variant:"loading",persistent:!0});try{const o=await Te(r,t?.directory,!0);if(!o||n.signal.aborted)return;n.toast.show({title:o.error?`${s} quota error`:`${s} Quota & Resets`,description:Zr(o),variant:o.error?"error":"default",duration:1e4})}catch(o){n.toast.show({title:`${s} quota error`,description:U(o),variant:"error"})}finally{a.dismiss()}}})),()=>{for(const t of Kt)try{t()}catch{}for(const t of pe.values())try{t.dismiss()}catch{}pe.clear(),ve.clear(),ke.clear(),Se.clear(),qe.clear(),ze.clear(),Ze.clear(),et.clear(),tt.clear(),fe.clear(),ht.clear(),oe.clear(),rt.clear(),bt.clear(),Le.clear(),xe.clear(),he.clear(),it.clear()}}});e.delegateEvents(["click"]);exports.default=ii;
