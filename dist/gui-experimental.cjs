"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),i=require("solid-js"),fe=require("@opencode/plugin/gui"),Un=require("@opencode/plugin/rpc"),Q={anyOf:[{type:"string"},{type:"null"}]},$n={anyOf:[{type:"number"},{type:"null"}]},sn={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:$n,resetLabel:Q},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},kn={type:"string",enum:["auto","accept-edits","default","plan"]},Wn={type:"string",enum:["default","discovered","config","custom"]},Hn={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},Ye={type:"object",properties:{status:Hn,accountEmail:Q,subscriptionType:Q,credentialExpiresAt:Q,checkedAt:$n,message:Q},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Qe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Wn,removable:{type:"boolean"},auth:Ye},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Qn={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Gn={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Kn={type:"object",properties:{profileId:{type:"string"},status:Gn,auth:Ye,authUrl:Q,commandHint:Q,message:Q},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Rt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Vn={type:"object",properties:{id:{type:"string"},kind:{type:"string",enum:["subagent","task"]},label:{type:"string"},description:{type:"string"},startedAt:{type:"number"},tools:{type:"number"},lastAction:{type:"string"},background:{type:"boolean"},stoppable:{type:"boolean"},backgroundable:{type:"boolean"}},required:["id","kind","label","startedAt","tools"],additionalProperties:!1},ln={type:"array",items:Vn},cn={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},Ge={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:kn,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:Q,autoCompactWindow:{type:"number"},lastError:Q},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},Jn={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Yn={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Xn={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:Jn},activity:{type:"array",items:Yn},credentialExpiresAt:Q,error:Q},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Zn=Un.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Qe}},required:["profiles"],additionalProperties:!1}},getState:{input:Rt,output:Ge},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:kn},required:["sessionID","profileId","mode"],additionalProperties:!1},output:Ge},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Ge},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Ge},resetSession:{input:Rt,output:Ge},stopBackgroundTask:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},taskId:{type:"string"}},required:["sessionID","profileId","taskId"],additionalProperties:!1},output:{type:"object",properties:{stopped:{type:"boolean"}},required:["stopped"],additionalProperties:!1}},backgroundTask:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},taskId:{type:"string"}},required:["sessionID","profileId","taskId"],additionalProperties:!1},output:{type:"object",properties:{moved:{type:"boolean"}},required:["moved"],additionalProperties:!1}},getActivity:{input:Rt,output:{type:"object",properties:{items:ln},required:["items"],additionalProperties:!1}},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:cn},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:cn},refreshModels:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},name:{type:"string"},updated:{type:"boolean"},modelCount:{type:"number"}},required:["profileId","name","updated","modelCount"],additionalProperties:!1}}},required:["profiles"],additionalProperties:!1}},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Xn},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[sn,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Qe,profiles:{type:"array",items:Qe},auth:Ye},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Qe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:Ye},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Kn},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Qe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Qn,authUrl:Q,commandHint:Q,message:Q},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:Ye},required:["profileId","auth"],additionalProperties:!1}},activityChanged:{schema:{type:"object",properties:{profileId:{type:"string"},sessionID:{type:"string"},items:ln},required:["profileId","sessionID","items"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:sn},required:["profileId"],additionalProperties:!1}}}});var er=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),tr=e.template("<div class=clm-loading-row><span>Loading settings..."),nr=e.template("<div class=clm-loading-row><span>Couldn't load the settings: "),Bt=e.template("<div class=clm-switch-group>"),rr=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),ir=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),ar=e.template("<div role=group class=clm-mode-grid>"),or=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat."),sr=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),dn=e.template("<span class=clm-check-icon aria-hidden=true>"),un=e.template("<button type=button class=clm-seg-btn><span>"),Tt=e.template("<p class=clm-auth-sub>"),Ke=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),lr=e.template("<div class=clm-code-row>"),Ve=e.template("<div class=clm-auth-actions>"),cr=e.template("<div class=clm-auth-box>"),dr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),ur=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),pr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),pt=e.template("<div class=clm-dlg-footer>"),pn=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),mn=e.template("<div class=clm-dlg>"),mr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),gr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),fr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),hr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),vr=e.template("<p class=clm-field-error>"),br=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),yr=e.template('<p class="clm-field-hint clm-mono">'),wr=e.template("<div class=clm-profile-list>"),Cr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),$r=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),gn=e.template("<p class=clm-field-hint>"),kr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),fn=e.template("<span class=clm-chip>"),Sr=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: on in this chat'),xr=e.template("<div class=clm-activity-list>"),_r=e.template('<div class=clm-sec><button type=button class="clm-sec-head clm-sec-toggle"><span class=clm-sec-title><span class=clm-caret aria-hidden=true>▸</span> Running now</span><span class=clm-sec-title>'),Pr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Ir=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Dr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Mr=e.template("<button type=button class=clm-usage-refresh>Background"),Ar=e.template("<button type=button class=clm-usage-refresh>Stop"),qr=e.template("<div class=clm-activity-row><div class=clm-activity-top><span class=clm-activity-label></span><span class=clm-activity-stats>"),zr=e.template('<span class="clm-activity-action clm-mono">'),hn=e.template("<p class=clm-hint>"),Lr=e.template("<div class=clm-usage-footer>"),jr=e.template("<span class=clm-usage-reset>"),Er=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Rr=e.template("<span>");const Je=1e4,Br=4e5,Tr=10080*60*1e3,Or=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Fr=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),vn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},mt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],ft=(t,g,C)=>`${t} ${t===1?g:C}`;function Nr(t){const g=t.filter(m=>m.kind==="task").length,C=t.length-g;return[C?ft(C,"agent","agents"):"",g?ft(g,"task","tasks"):""].filter(Boolean).join(" · ")}function Ur(t){const g=t.filter(m=>m.kind==="task").length,C=t.length-g;return C?ft(C,"agent","agents"):g?ft(g,"task","tasks"):""}function Wr(t){const g=Math.max(0,Math.floor(t/1e3));if(g<60)return`${g}s`;const C=Math.floor(g/60);return C<60?`${C}m ${g%60}s`:`${Math.floor(C/60)}h ${C%60}m`}function U(t){if(t instanceof Error)return t.message;if(typeof t=="string")return t;if(t&&typeof t=="object"){const g=t.message;if(typeof g=="string"&&g.trim().length>0)return g}try{const g=JSON.stringify(t);return g===void 0?String(t):g}catch{return String(t)}}function Hr(t){return!!(t&&t.startsWith("claude")&&t!=="claude-agent")}function Qr(t){const g=/^claude(\d+)$/.exec(t);return g?`Claude ${g[1]}`:t==="claude"?"Claude":t}function bn(t){const C=t.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(C.length===0)return"";let m;return C[0]==="claude"?C.length===1?m="claude":C.length===2&&/^\d+$/.test(C[1])?m=`claude${C[1]}`:m=C.join("-"):C[0].startsWith("claude")?m=C.join("-"):m=`claude-${C.join("-")}`,m.slice(0,48).replace(/-+$/,"")}function yn(t,g,C){const m=t.trim();return m?m==="claude"||m==="claude-agent"?`ID "${m}" is reserved so the built-in Claude Agent remains untouched.`:g.some(L=>L.id===m)?`A Claude profile with ID "${m}" already exists.`:Fr.has(m)||C.has(m)?`ID "${m}" conflicts with a built-in OpenCode provider.`:m.length<2||m.length>48?"Profile ID must be between 2 and 48 characters.":Or.test(m)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function wn(t,g,C){const m=t.trim()||"claude-custom",L=m.startsWith("claude")?`.${m}`:`.claude-${m}`;for(const re of g){const G=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(re.configDir);if(G&&G[1])return`${G[1]}${G[2]}${L}`}return C==="windows"?`~\\${L}`:`~/${L}`}function Cn(t){const g=typeof t=="number"&&Number.isFinite(t)&&t>0?t:Br;return g>=1e3?`${Math.round(g/1e3)}k`:String(g)}function Gr(t){const g=t.trim().replace(/^resets\s+/i,"");if(!g)return"";let C="";try{C=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(C){const m=` (${C})`;if(g.toLowerCase().endsWith(m.toLowerCase()))return g.slice(0,-m.length).trim()}return g}function gt(t){const g=Gr(t);return g?`resets ${g}`:""}const Xe=5;function Kr(t){const g='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(t<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${g}</svg>`;if(t>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${g}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const C=2.375,m=2*Math.PI*C,L=(t/100*m).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${g}<circle cx="8" cy="8" r="${C}" fill="none" stroke="currentColor" stroke-width="${2*C}" stroke-dasharray="${L} ${m.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const Vr=Object.fromEntries(Array.from({length:100/Xe+1},(t,g)=>[`quota${g*Xe}`,Kr(g*Xe)])),Jr={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function Yr(t){return t>=90?"low":t>=75?"warn":"ok"}function Sn(t){const g=t.requests.toLocaleString("en-US"),C=t.sessions.toLocaleString("en-US"),m=t.sessions===1?"session":"sessions";return`${t.window}: ${g} req · ${C} ${m}`}function Xr(t,g){if(!t)return null;const C=Date.parse(t);if(!Number.isFinite(C))return null;const m=C-g;if(m>Tr)return null;if(m<=0)return"Claude credentials expired. Sign in again to continue.";const L=Math.max(1,Math.ceil(m/6e4)),re=Math.floor(L/1440),G=Math.ceil(L/60),he=re>=1?`${re} ${re===1?"day":"days"}`:G>=1?`${G} ${G===1?"hour":"hours"}`:`${L}m`,Se=new Date(C),pe=`${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Se.getMonth()]} ${Se.getDate()}`;return`Credentials expire in ${he} (${pe}).`}function Zr(t){return t.map(g=>g.updated?`${g.name}: ${g.modelCount} models`:`${g.name}: no answer, list unchanged`).join(`
`)||"No Claude profiles configured."}function ei(t){if(t.error)return t.error;const g=t.buckets.map(C=>{const m=Math.max(0,Math.min(100,Math.round(C.remainingPercent))),L=gt(C.resetLabel);return`${C.label}: ${m}% left${L?` · ${L}`:""}`});return t.activity.length>0&&g.push(t.activity.map(Sn).join(" · ")),g.length>0?g.join(`
`):"No quota data available."}function ti(t){switch(t){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function ni(t){switch(t){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function ri(t){return t==="starting"||t==="awaiting_browser"||t==="awaiting_code"||t==="verifying"}function Ot(t){switch(t){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const ii=`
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
`,ai=fe.Plugin.define({icons:Vr,setup(t){t.add(fe.Style,ii);const g=i.getOwner(),C=(n,r)=>i.runWithOwner(g,()=>t.dialogs.open(n,r)),m=()=>t.client.rpc(Zn),[L,re]=i.createSignal(void 0);let G=null,he=0,Se=0;const pe=new Map,xe=new Set,qe=new Set,ze=new Map,Ze=new Map,et=new Map,tt=new Map,ve=new Map,ht=new Map,vt=new Map,nt=new Set,se=new Map,rt=new Map,bt=new Map,Le=new Set,_e=new Set,be=new Map,it=new Map,ye=new Map,me=new Map,J=(n,r)=>`${n}\0${r}`,je=n=>{const r=(Ze.get(n)??0)+1;return Ze.set(n,r),r},yt=(n,r)=>{const o=J(n,r);let a=pe.get(o);return a||(a=i.createSignal(void 0),pe.set(o,a)),a},wt=n=>{let r=vt.get(n);return r||(r=i.createSignal(void 0),vt.set(n,r)),r},Ft=new Map,at=new Set,Ct=new Map,Nt=n=>{const r=(Ct.get(n)??0)+1;return Ct.set(n,r),r},ot=(n,r)=>{const o=J(n,r);let a=Ft.get(o);return a||(a=i.createSignal([]),Ft.set(o,a)),a},Ut=(n,r,o,a=!1)=>{const s=J(n,r);if(!n||!a&&at.has(s))return;at.add(s);const u=Nt(s);m().getActivity({sessionID:n,profileId:r},B(o)).then(p=>{!t.signal.aborted&&Ct.get(s)===u&&ot(n,r)[1](p.items)}).catch(()=>{at.delete(s)})},$t=n=>{let r=ve.get(n);return r||(r=i.createSignal(void 0),ve.set(n,r)),r},Wt=n=>{let r=ht.get(n);return r||(r=i.createSignal(!1),ht.set(n,r)),r},Ee=n=>{let r=rt.get(n);return r||(r=i.createSignal(void 0),rt.set(n,r)),r},kt=n=>{let r=bt.get(n);return r||(r=i.createSignal(!1),bt.set(n,r)),r},Y=n=>{let r=it.get(n);return r||(r=i.createSignal(void 0),it.set(n,r)),r},Re=(n,r)=>{const[,o]=Ee(n);Le.add(n),be.delete(n),o(r)},st=n=>{for(const r of n)r.auth&&Re(r.id,r.auth)},Ht=n=>{Le.delete(n),be.delete(n),rt.get(n)?.[1](void 0),it.get(n)?.[1](void 0),ve.get(n)?.[1](void 0),vt.get(n)?.[1](void 0),nt.delete(n),me.get(n)?.dismiss(),me.delete(n);const r=`\0${n}`;for(const o of xe)o.endsWith(r)&&xe.delete(o);for(const o of pe.keys())o.endsWith(r)&&pe.get(o)?.[1](void 0)},B=n=>({...n?{location:{directory:n}}:{},signal:t.signal}),ie=()=>{const n=t.sessions.current();if(!n)return;const r=n.directory??n.location?.directory;return{sessionID:n.id,directory:r}},St=()=>{const n=new Set,r=[],o=t.sessions.current()?.server;o&&(n.add(o.id),r.push(o));for(const a of t.servers.list()){if(n.has(a))continue;const s=t.servers.get(a);s?.builtin&&(n.add(a),r.push(s))}if(r.length===0)for(const a of t.servers.list()){const s=t.servers.get(a);if(s){r.push(s);break}}return r},lt=async n=>{const r=St(),o=t.sessions.current()?.location,a=[];n&&a.push({directory:n}),o&&o.directory!==n&&a.push(o),a.length===0&&a.push(void 0),await Promise.all(r.flatMap(s=>a.map(async u=>{try{s.data.location.provider.invalidate(u),s.data.location.model.invalidate(u),await Promise.all([s.data.location.provider.sync(u),s.data.location.model.sync(u)])}catch{}})))},we=(n,r=!1)=>{const o=i.untrack(L);if(!r&&o!==void 0)return Promise.resolve(o);if(t.signal.aborted)return Promise.resolve(void 0);if(!r&&G)return G;if(!r&&he>0&&Date.now()-he<Je)return Promise.resolve(void 0);const a=++Se,s=m().listProfiles({},B(n)).then(u=>t.signal.aborted||a!==Se?i.untrack(L):(he=0,re(u.profiles),st(u.profiles),u.profiles)).catch(()=>{a===Se&&(he=Date.now())}).finally(()=>{G===s&&(G=null)});return G=s,s},ct=n=>{if(!n)return!1;const r=L();return r===void 0?Hr(n):r.some(o=>o.id===n)},xt=n=>L()?.find(r=>r.id===n),X=(n,r)=>{if(r?.profileName)return r.profileName;const o=xt(n);return o?.name?o.name:Qr(n)},Be=(n,r,o,a)=>{const s=J(n,r);if(a!==void 0){const p=et.get(s)??0;if(a<p)return;et.set(s,a)}else et.set(s,Ze.get(s)??0);const[,u]=yt(n,r);xe.add(s),ze.delete(s),u(o)},dt=(n,r,o,a=!1)=>{if(!n||!r||t.signal.aborted)return Promise.resolve();const s=J(n,r);if(!a){if(xe.has(s)||qe.has(s))return Promise.resolve();const f=ze.get(s);if(f!==void 0&&Date.now()-f<Je)return Promise.resolve()}const u=je(s);qe.add(s);const p=m().getState({sessionID:n,profileId:r},B(o)).then(f=>{t.signal.aborted||Be(n,r,f,u)}).catch(()=>{ze.set(s,Date.now())}).finally(()=>{qe.delete(s)});return tt.set(s,p),p.finally(()=>{tt.get(s)===p&&tt.delete(s)}),p},Pe=(n,r,o=!1)=>{if(t.signal.aborted)return Promise.resolve(void 0);const a=n??"*";if(!o){if(n&&Le.has(n)||_e.has(a))return Promise.resolve(void 0);const s=be.get(a);if(s!==void 0&&Date.now()-s<Je)return Promise.resolve(void 0)}return _e.add(a),n&&kt(n)[1](!0),m().getAuthStatus({...n?{profileId:n}:{},...o?{force:!0}:{}},B(r)).then(s=>{if(!t.signal.aborted){be.delete(a);for(const u of s.statuses)Re(u.profileId,u.auth);return s}}).catch(()=>{be.set(a,Date.now())}).finally(()=>{_e.delete(a),n&&kt(n)[1](!1)})},xn=(n,r,o)=>{if(!n||!r)return;const a=J(n,r),s=!xe.has(a)&&!qe.has(a)&&(()=>{const p=ze.get(a);return p===void 0||Date.now()-p>=Je})(),u=!Le.has(r)&&!_e.has(r)&&!_e.has("*")&&(()=>{const p=be.get(r);return p===void 0||Date.now()-p>=Je})();nt.has(r)||(nt.add(r),queueMicrotask(()=>{m().getLiveQuota({profileId:r},B(o)).then(p=>{const[f,l]=wt(r);p.live&&p.live.windows.length>0&&(!f()||p.live.at>f().at)&&l(p.live)}).catch(()=>nt.delete(r))})),!(!s&&!u)&&queueMicrotask(()=>{i.untrack(()=>{we(o),s&&dt(n,r,o,!1),u&&Pe(r,o,!1)})})},Te=(n,r,o=!1)=>{if(!n||t.signal.aborted)return Promise.resolve(void 0);const a=se.get(n);if(a&&!o)return a;const[,s]=$t(n),[,u]=Wt(n);u(!0);const p=m().getUsage({profileId:n,force:o},B(r)).then(f=>{if(!t.signal.aborted)return se.get(n)===p&&s(f),f}).catch(f=>{if(t.signal.aborted)return;const l={profileId:n,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(f)};return se.get(n)===p&&s(l),l}).finally(()=>{se.get(n)===p&&(se.delete(n),u(!1))});return se.set(n,p),p},Qt=async(n,r)=>{const o=ie(),a=r??o?.directory,s=[Pe(n,a,!0),we(a,!0),Te(n,a,!0)],u=new Set;o&&(u.add(o.sessionID),s.push(dt(o.sessionID,n,a,!0)));const p=`\0${n}`;for(const f of pe.keys()){if(!f.endsWith(p))continue;const l=f.slice(0,-p.length);!l||u.has(l)||(u.add(l),s.push(dt(l,n,a,!0)))}await Promise.all(s)},_t=async(n,r)=>{const o=t.screen.current();if(!o)return!1;const a=()=>{const s=o.composer.model(),u=t.sessions.current()?.server??St()[0],p=r?{directory:r}:t.sessions.current()?.location,l=(u?.data.location.model.list(p)??[]).filter(y=>y.providerID===n),_=[];s?.modelID&&l.some(y=>(y.modelID??y.id)===s.modelID)&&_.push(s.modelID);for(const y of l){const w=y.modelID??y.id;w&&!_.includes(w)&&_.push(w)}for(const y of["claude-opus-5-5","claude-sonnet-5-5"])_.includes(y)||_.push(y);for(const y of _)if(o.composer.setModel({providerID:n,modelID:y}))return!0;return!1};return a()?!0:(await lt(r),a())},Gt=async(n,r)=>{const[o,a]=Y(n),s=i.untrack(o);s&&a({...s,cancelling:!0});try{await m().cancelLogin({profileId:n},B(r))}catch(u){t.toast.show({title:"Failed to cancel sign-in",description:U(u),variant:"error"})}finally{const u=i.untrack(o);u&&u.cancelling&&a({...u,cancelling:!1})}},_n=async(n,r,o)=>{const a=r.trim();if(!a)return!1;const[s,u]=Y(n),p=i.untrack(s);p&&u({...p,submittingCode:!0});try{const f=await m().submitLoginCode({profileId:n,code:a},B(o));if(!f.submitted){const l=i.untrack(s);l&&u({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return f.submitted}catch(f){const l=i.untrack(s);return l&&u({...l,submittingCode:!1,message:U(f)}),!1}finally{const f=i.untrack(s);f&&f.submittingCode&&u({...f,submittingCode:!1})}},Pn=n=>{const[r,o]=Y(n),a=i.untrack(r);a&&!a.active&&o(void 0)},Oe=(n,r,o)=>{if(t.signal.aborted)return Promise.resolve(void 0);const a=ye.get(n);if(a)return a;const s=X(n,void 0),[,u]=Y(n);u({profileId:n,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),me.get(n)?.dismiss();const p=t.toast.show({title:`Signing in to ${s}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{Gt(n,r)}}]});me.set(n,p);const f=m().loginProfile({profileId:n},B(r)).then(async l=>{if(!t.signal.aborted){if(Re(l.profileId,l.auth),u({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Qt(l.profileId,r),t.signal.aborted)return l;t.toast.show({title:`${X(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?t.toast.show({title:`${X(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?t.toast.show({title:`${X(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):t.toast.show({title:l.status==="timeout"?`${X(l.profileId,void 0)} sign-in timed out`:`${X(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(t.signal.aborted)return;const _=U(l);u({profileId:n,active:!1,phase:"error",authUrl:null,commandHint:null,message:_,submittingCode:!1,cancelling:!1}),t.toast.show({title:`${s} sign-in failed`,description:_,variant:"error"})}).finally(()=>{ye.get(n)===f&&ye.delete(n),me.get(n)===p&&me.delete(n),p.dismiss()});return ye.set(n,f),f},Kt=[],Ie=m().events;Ie?.on&&Kt.push(Ie.on("profilesChanged",n=>{const r=n?.data;r&&(he=0,re(r.profiles),st(r.profiles),r.reason==="removed"&&Ht(r.profileId),lt(ie()?.directory))},{signal:t.signal}),Ie.on("loginProgress",n=>{const r=n?.data;if(!r)return;const[o,a]=Y(r.profileId),s=i.untrack(o),u=ri(r.phase),p=r.authUrl??(r.phase==="awaiting_browser"||r.phase==="awaiting_code"||r.phase==="verifying"?s?.authUrl??null:null);a({profileId:r.profileId,active:u,phase:r.phase,authUrl:p,commandHint:r.commandHint??(r.phase==="tty_required"?s?.commandHint??null:null),message:r.message,submittingCode:u?s?.submittingCode??!1:!1,cancelling:u?s?.cancelling??!1:!1}),r.phase==="authenticated"&&!ye.has(r.profileId)&&Qt(r.profileId,ie()?.directory)},{signal:t.signal}),Ie.on("authChanged",n=>{const r=n?.data;r&&(Re(r.profileId,r.auth),r.auth.status==="authenticated"&&!ye.has(r.profileId)&&ve.get(r.profileId)?.[0]()?.error&&Te(r.profileId,ie()?.directory,!0))},{signal:t.signal}),Ie.on("activityChanged",n=>{const r=n?.data;if(!r?.sessionID||!r.profileId||!Array.isArray(r.items))return;const o=J(r.sessionID,r.profileId);at.add(o),Nt(o),ot(r.sessionID,r.profileId)[1](r.items)},{signal:t.signal}),Ie.on("usageChanged",n=>{const r=n?.data?.profileId,o=n?.data?.live;if(r&&o&&o.windows.length>0){const[a,s]=wt(r);(!a()||o.at>=a().at)&&s(o)}!r||!ve.has(r)||se.has(r)||m().getUsage({profileId:r,cachedOnly:!0},B(ie()?.directory)).then(a=>{if(t.signal.aborted||a.error||a.buckets.length===0||se.has(r))return;const s=ve.get(r);!s||a.fetchedAt<(s[0]()?.fetchedAt??0)||s[1](a)}).catch(()=>{})},{signal:t.signal})),queueMicrotask(()=>{we(),Pt()});const[Fe,Vt]=i.createSignal(void 0);function Pt(n){return m().getChatDefaults({},B(n)).then(r=>{t.signal.aborted||Vt(r)}).catch(()=>{})}function In(n){const[r,o]=i.createSignal(void 0),[a,s]=i.createSignal(!1),[u,p]=i.createSignal(null),f=`clm-defaults-${Math.random().toString(36).slice(2,8)}`,l=()=>{p(null),m().getChatDefaults({},B(n.directory)).then(y=>{t.signal.aborted||o(y)}).catch(y=>{t.signal.aborted||p(U(y))})};l();const _=async y=>{if(!a()){s(!0);try{const w=await m().setChatDefaults(y,B(n.directory));t.signal.aborted||(o(w),Vt(w))}catch(w){t.toast.show({title:"Couldn't save the settings",description:U(w),variant:"error"})}finally{s(!1)}}};return(()=>{var y=er();return y.firstChild,e.insert(y,e.createComponent(i.Show,{get when(){return r()},get fallback(){return e.createComponent(i.Show,{get when(){return u()},get fallback(){return(()=>{var w=tr(),S=w.firstChild;return e.insert(w,e.createComponent(t.ui.Loader,{size:"small"}),S),w})()},children:w=>(()=>{var S=nr(),b=S.firstChild;return b.firstChild,e.insert(b,w,null),e.insert(S,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"refresh",onClick:l,children:"Retry"}),null),S})()})},children:w=>[(()=>{var S=Bt();return e.insert(S,e.createComponent(t.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return w().codeMode},onChange:b=>{_({codeMode:b})},get disabled(){return a()}})),S})(),rr(),(()=>{var S=ir(),b=S.firstChild;return e.setAttribute(b,"id",`${f}-mode`),S})(),(()=>{var S=ar();return e.setAttribute(S,"aria-labelledby",`${f}-mode`),e.insert(S,e.createComponent(i.For,{each:mt,children:b=>(()=>{var v=un(),d=v.firstChild;return v.$$click=()=>{_({mode:b.id})},e.insert(d,()=>b.label),e.insert(v,e.createComponent(i.Show,{get when(){return w().mode===b.id},get children(){var h=dn();return e.insert(h,e.createComponent(t.ui.Icon,{name:"check-small",size:"small"})),h}}),null),e.effect(h=>{var $=w().mode===b.id,E=a(),q=b.detail;return $!==h.e&&e.setAttribute(v,"aria-pressed",h.e=$),E!==h.t&&(v.disabled=h.t=E),q!==h.a&&e.setAttribute(v,"title",h.a=q),h},{e:void 0,t:void 0,a:void 0}),v})()})),S})(),or(),(()=>{var S=Bt();return e.insert(S,e.createComponent(t.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return w().remember},onChange:b=>{_({remember:b})},get disabled(){return a()}})),S})(),sr()]}),null),y})()}function It(n){const[r,o]=i.createSignal(""),[a,s]=i.createSignal(null);let u;i.onCleanup(()=>{u!==void 0&&clearTimeout(u)});const p=()=>Ee(n.profileId)[0](),f=()=>kt(n.profileId)[0](),l=()=>Y(n.profileId)[0](),_=()=>{const v=p()?.status;return v==="unauthenticated"||v==="expired"},y=()=>{const v=l();return v?.active||v&&(v.phase==="tty_required"||v.phase==="error"||v.phase==="timeout")?!0:_()||!!(n.showWhenHealthy&&p()?.status==="authenticated")},w=async(v,d)=>{try{await t.system.copy(v),s(d),u!==void 0&&clearTimeout(u),u=setTimeout(()=>{u=void 0,!t.signal.aborted&&a()===d&&s(null)},1800)}catch(h){t.toast.show({title:"Copy failed",description:U(h),variant:"error"})}},S=async()=>{const v=r().trim();if(!v)return;await _n(n.profileId,v,n.directory)&&o("")},b=()=>{const v=l();return v?.active?"info":v?.phase==="error"||v?.phase==="timeout"?"danger":v?.phase==="tty_required"||_()?"warning":"neutral"};return e.createComponent(i.Show,{get when(){return y()},get children(){var v=cr();return e.insert(v,e.createComponent(i.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(i.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(i.Show,{get when(){return _()},get fallback(){return e.createComponent(i.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var d=Ke(),h=d.firstChild,$=h.nextSibling,E=$.firstChild;return e.insert(h,e.createComponent(t.ui.Icon,{name:"check-small",size:"small"})),e.insert(E,(()=>{var q=e.memo(()=>!!p()?.accountEmail);return()=>q()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),d})()},get children(){return[(()=>{var d=Ke(),h=d.firstChild,$=h.nextSibling,E=$.firstChild;return e.insert(h,e.createComponent(t.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(E,()=>Ot(l().phase)),e.insert($,e.createComponent(i.Show,{get when(){return l()?.message},get children(){var q=Tt();return e.insert(q,()=>l().message),q}}),null),d})(),(()=>{var d=Ve();return e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Oe(n.profileId,n.directory)},children:"Try again"}),null),e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>Pn(n.profileId),children:"Dismiss"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),h=d.firstChild,$=h.nextSibling,E=$.firstChild;return e.insert(h,e.createComponent(t.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert($,e.createComponent(i.Show,{get when(){return l()?.message??p()?.message},children:q=>(()=>{var T=Tt();return e.insert(T,q),T})()}),null),d})(),(()=>{var d=Ve();return e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Oe(n.profileId,n.directory)},children:"Sign in"}),null),e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return f()},onClick:()=>{Pe(n.profileId,n.directory,!0)},children:"Recheck"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),h=d.firstChild,$=h.nextSibling,E=$.firstChild;return e.insert(h,e.createComponent(t.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),d})(),e.createComponent(i.Show,{get when(){return l()?.commandHint},children:d=>(()=>{var h=dr(),$=h.firstChild;return e.insert($,d),e.insert(h,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{w(d(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),h})()}),(()=>{var d=Ve();return e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return f()},onClick:()=>{Pe(n.profileId,n.directory,!0)},children:"Recheck"}),null),e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Oe(n.profileId,n.directory)},children:"Retry"}),null),d})()]}})},get children(){return[(()=>{var d=Ke(),h=d.firstChild,$=h.nextSibling,E=$.firstChild;return e.insert(h,e.createComponent(t.ui.Loader,{size:"small"})),e.insert(E,()=>Ot(l().phase)),e.insert($,e.createComponent(i.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Ot(l().phase)},get children(){var q=Tt();return e.insert(q,()=>l().message),q}}),null),d})(),e.createComponent(i.Show,{get when(){return l()?.authUrl},children:d=>(()=>{var h=Ve();return e.insert(h,e.createComponent(t.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>t.system.openExternal(d()),children:"Open link"}),null),e.insert(h,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{w(d(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),h})()}),e.createComponent(i.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var d=lr();return e.insert(d,e.createComponent(t.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return r()},onInput:o,onSubmit:()=>{S()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!r().trim()},onClick:()=>{S()},children:"Submit"}),null),d}}),(()=>{var d=Ve();return e.insert(d,e.createComponent(t.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{Gt(n.profileId,n.directory)},children:"Cancel"})),d})()]}})),e.effect(d=>{var h=b(),$=_()||l()?.phase==="error"?"alert":void 0;return h!==d.e&&e.setAttribute(v,"data-tone",d.e=h),$!==d.t&&e.setAttribute(v,"role",d.t=$),d},{e:void 0,t:void 0}),v}})}function Dn(n,r){C(o=>{const[a,s]=i.createSignal(!1),[u,p]=i.createSignal(!1),[f,l]=i.createSignal(null),_=async()=>{if(!u()){l(null),p(!0);try{const y=await m().removeProfile({profileId:n.id,deleteConfigDir:a()},B(r));re(y.profiles),st(y.profiles),Ht(y.removedId),await lt(r),t.screen.current()?.composer.model()?.providerID===y.removedId&&y.profiles.length>0&&await _t(y.profiles[0].id,r),t.toast.show({title:`Removed ${n.name}`,description:y.deletedConfigDir?`Deleted ${n.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(y){l(U(y))}finally{p(!1)}}};return e.createComponent(t.ui.Dialog,{get title(){return`Remove ${n.name}?`},get description(){return`Remove profile "${n.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var y=pt();return e.insert(y,e.createComponent(t.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return u()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(y,e.createComponent(t.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return u()},onClick:()=>{_()},children:"Remove profile"}),null),y})()},get children(){var y=pr(),w=y.firstChild,S=w.nextSibling;return e.insert(w,()=>n.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(S,e.createComponent(t.ui.Switch,{label:"Also delete profile folder on disk",get description(){return n.configDir},get checked(){return a()},onChange:s,get disabled(){return u()}})),e.insert(y,e.createComponent(i.Show,{get when(){return a()},get children(){var b=ur(),v=b.firstChild,d=v.nextSibling,h=d.firstChild,$=h.nextSibling;return e.insert(v,e.createComponent(t.ui.Icon,{name:"warning",size:"small"})),e.insert($,()=>n.configDir),b}}),null),e.insert(y,e.createComponent(i.Show,{get when(){return f()},children:b=>(()=>{var v=pn(),d=v.firstChild,h=d.nextSibling;return e.insert(d,e.createComponent(t.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(h,b),v})()}),null),y}})})}function Dt(n){const o=ie()?.directory;we(o),C(a=>{const s=n?.trim()??"",[u,p]=i.createSignal(s),[f,l]=i.createSignal(s?bn(s):""),[_,y]=i.createSignal(!1),[w,S]=i.createSignal(""),[b,v]=i.createSignal(!0),[d,h]=i.createSignal(!0),[$,E]=i.createSignal(!1),[q,T]=i.createSignal(null),[H,Ne]=i.createSignal(null),[z,Z]=i.createSignal(!1),le=i.createMemo(()=>{const P=new Set,k=new Set((L()??[]).map(I=>I.id)),D=o?{directory:o}:t.sessions.current()?.location;for(const I of St()){const K=I.data.location.provider.list(D)??[];for(const te of K)k.has(te.id)||P.add(te.id)}return P}),ee=i.createMemo(()=>{const P=f().trim(),k=u().trim().length>0;return!P&&!k&&!_()?null:yn(P,L()??[],le())}),ce=i.createMemo(()=>{const P=w().trim();return P||wn(f(),L()??[],t.desktop?.os)}),de=()=>!$()&&u().trim().length>0&&yn(f(),L()??[],le())===null;i.createEffect(()=>{if(!z())return;const P=H();if(!P)return;const k=Y(P.id)[0]();k&&!k.active&&k.phase==="authenticated"&&(Z(!1),a.close())});const De=P=>{p(P),T(null),_()||l(bn(P))},ge=P=>{y(!0),l(P.toLowerCase()),T(null)},Ce=async()=>{if(t.desktop)try{const k=(await t.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];k&&(S(k),T(null))}catch(P){T(U(P))}},ue=async()=>{if(!de())return;const P=u().trim(),k=f().trim(),D=w().trim();T(null),E(!0);try{const I=await m().addProfile({name:P,id:k,...D?{configDir:D}:{}},B(o));re(I.profiles),st(I.profiles),Re(I.profile.id,I.auth),await lt(o),d()&&await _t(I.profile.id,o),t.toast.show({title:`Added ${I.profile.name}`,description:I.profile.configDir,variant:"success"}),b()&&I.auth.status!=="authenticated"?(Ne(I.profile),Z(!0),Oe(I.profile.id,o)):a.close()}catch(I){T(U(I))}finally{E(!1)}};return e.createComponent(t.ui.Dialog,{get title(){return e.memo(()=>!!H())()?`Sign in to ${H().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!H())()?`Profile "${H().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(i.Show,{get when(){return!H()},get fallback(){return(()=>{var P=pt();return e.insert(P,e.createComponent(t.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const k=H()?.id;return k&&Y(k)[0]()?.active?"Skip for now":"Done"})()}})),P})()},get children(){var P=pt();return e.insert(P,e.createComponent(t.ui.Button,{variant:"neutral",get disabled(){return $()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(P,e.createComponent(t.ui.Button,{variant:"contrast",icon:"plus",get busy(){return $()},get disabled(){return!de()},onClick:()=>{ue()},children:"Add profile"}),null),P}})},get children(){var P=mn();return e.insert(P,e.createComponent(i.Show,{get when(){return H()},get fallback(){return[(()=>{var k=mr();return k.firstChild,e.insert(k,e.createComponent(t.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return u()},onInput:De,onSubmit:()=>{ue()},get disabled(){return $()},autofocus:!0}),null),k})(),(()=>{var k=gr();return k.firstChild,e.insert(k,e.createComponent(t.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return f()},onInput:ge,onSubmit:()=>{ue()},get disabled(){return $()},get invalid(){return!!ee()}}),null),e.insert(k,e.createComponent(i.Show,{get when(){return ee()},get fallback(){return hr()},children:D=>(()=>{var I=vr();return e.insert(I,D),I})()}),null),k})(),(()=>{var k=fr(),D=k.firstChild,I=D.nextSibling,K=I.firstChild,te=I.nextSibling,Mt=te.firstChild,At=Mt.nextSibling;return e.insert(K,e.createComponent(t.ui.TextInput,{label:"Config Folder",get placeholder(){return wn(f(),L()??[],t.desktop?.os)},get value(){return w()},onInput:Ue=>{S(Ue),T(null)},get disabled(){return $()}})),e.insert(I,e.createComponent(i.Show,{get when(){return t.desktop},get children(){return e.createComponent(t.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return $()},onClick:()=>{Ce()},children:"Browse"})}}),null),e.insert(At,ce),k})(),(()=>{var k=Bt();return e.insert(k,e.createComponent(t.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return b()},onChange:v,get disabled(){return $()}}),null),e.insert(k,e.createComponent(t.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return d()},onChange:h,get disabled(){return $()}}),null),k})(),e.createComponent(i.Show,{get when(){return q()},children:k=>(()=>{var D=pn(),I=D.firstChild,K=I.nextSibling;return e.insert(I,e.createComponent(t.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(K,k),D})()})]},children:k=>[(()=>{var D=br(),I=D.firstChild,K=I.firstChild,te=K.nextSibling;return e.insert(K,()=>k().name),e.insert(te,()=>k().id),D})(),(()=>{var D=yr();return e.insert(D,()=>k().configDir),D})(),e.createComponent(It,{get profileId(){return k().id},directory:o,showWhenHealthy:!0})]})),P}})})}function Jt(){const r=ie()?.directory;C(o=>{const[a,s]=i.createSignal(!1),[u,p]=i.createSignal(null),f=async w=>{s(!0);try{await we(r,!0),await Pe(void 0,r,w)}finally{s(!1)}};queueMicrotask(()=>{f(!1)});const l=()=>t.screen.current()?.composer.model()?.providerID,_=async w=>{if(!u()){p(w);try{await _t(w,r)||t.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},y=async w=>{if(t.desktop)try{await t.desktop.reveal(w)||t.toast.show({title:"Profile folder does not exist on disk yet",description:w,variant:"default"})}catch(S){t.toast.show({title:"Could not reveal folder",description:U(S),variant:"error"})}};return e.createComponent(t.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var w=pt();return e.insert(w,e.createComponent(t.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{f(!0)},children:"Refresh"}),null),e.insert(w,e.createComponent(t.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),Dt()},children:"Add profile"}),null),e.insert(w,e.createComponent(t.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),w})()},get children(){var w=mn();return e.insert(w,e.createComponent(i.Show,{get when(){return L()!==void 0},get fallback(){return(()=>{var S=Cr(),b=S.firstChild;return e.insert(S,e.createComponent(t.ui.Loader,{size:"small"}),b),S})()},get children(){return e.createComponent(i.Show,{get when(){return(L()??[]).length>0},get fallback(){return $r()},get children(){var S=wr();return e.insert(S,e.createComponent(i.For,{get each(){return(L()??[]).map(b=>b.id)},children:b=>{const v=()=>xt(b),d=()=>Ee(b)[0]()??v()?.auth,h=()=>Y(b)[0](),$=()=>ti(d()?.status),E=()=>ni(v()?.source),q=()=>l()===b,T=()=>v()?.source==="config",H=()=>T()||v()?.removable===!1,Ne=()=>{const z=h();return z?z.active||z.phase==="tty_required"||z.phase==="error"||z.phase==="timeout":!1};return e.createComponent(i.Show,{get when(){return v()},children:z=>(()=>{var Z=kr(),le=Z.firstChild,ee=le.firstChild,ce=ee.firstChild,de=ce.firstChild,De=de.nextSibling,ge=De.nextSibling,Ce=ge.nextSibling,ue=ce.nextSibling,P=ue.firstChild,k=ee.nextSibling;return e.insert(de,()=>z().name),e.insert(De,()=>z().id),e.insert(ge,()=>$().label),e.insert(ce,e.createComponent(i.Show,{get when(){return E()},children:D=>(()=>{var I=fn();return e.insert(I,D),I})()}),Ce),e.insert(Ce,()=>Cn(z().autoCompactWindow)),e.insert(ee,e.createComponent(i.Show,{get when(){return d()?.accountEmail||d()?.subscriptionType},get children(){var D=gn();return e.insert(D,()=>[d()?.accountEmail,d()?.subscriptionType].filter(Boolean).join(" · ")),D}}),ue),e.insert(P,()=>z().configDir),e.insert(ue,e.createComponent(i.Show,{get when(){return t.desktop},get children(){return e.createComponent(t.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(t.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${z().name}`},size:"small",variant:"ghost-muted",onClick:()=>{y(z().configDir)}})}})}}),null),e.insert(k,e.createComponent(t.ui.Button,{size:"small",get variant(){return q()?"neutral":"contrast"},get icon(){return q()?"check-small":void 0},get busy(){return u()===z().id},get disabled(){return q()||!t.screen.current()},onClick:()=>{_(z().id)},get children(){return q()?"In use":"Use"}}),null),e.insert(k,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!h()?.active},onClick:()=>{Oe(z().id,r)},get children(){return d()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(k,e.createComponent(t.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return H()},onClick:()=>Dn(z(),r),children:"Remove"}),null),e.insert(Z,e.createComponent(i.Show,{get when(){return H()},get children(){var D=gn();return e.insert(D,()=>T()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),D}}),null),e.insert(Z,e.createComponent(i.Show,{get when(){return Ne()},get children(){return e.createComponent(It,{get profileId(){return z().id},directory:r})}}),null),e.effect(D=>{var I=q()?"true":"false",K=$().tone,te=z().configDir;return I!==D.e&&e.setAttribute(Z,"data-active",D.e=I),K!==D.t&&e.setAttribute(ge,"data-tone",D.t=K),te!==D.a&&e.setAttribute(P,"title",D.a=te),D},{e:void 0,t:void 0,a:void 0}),Z})()})}})),S}})}}),null),e.insert(w,e.createComponent(In,{directory:r}),null),w}})})}function Mn(n){const r=i.createUniqueId(),[o,a]=i.createSignal(null),[s,u]=i.createSignal(null),[p,f]=i.createSignal(!1),[l,_]=i.createSignal(null),[y,w]=i.createSignal(Date.now());let S=i.untrack(()=>{const c=n.screen.composer.model()?.providerID;return ct(c)?c:""});const b=()=>{const c=n.screen.composer.model()?.providerID;return ct(c)?(S=c,c):S},v=()=>n.session.id,d=()=>n.session.directory,h=()=>{const c=b();return c?ot(v(),c)[0]():[]},[$,E]=i.createSignal(Date.now());i.createEffect(()=>{const c=b(),M=v(),R=d();c&&i.untrack(()=>Ut(M,c,R,!0))});const q=i.createMemo(()=>[...h()].sort((c,M)=>+(c.kind==="task")-+(M.kind==="task"))),[T,H]=i.createSignal(!1),Ne=i.createMemo(()=>h().length>0&&T());i.createEffect(()=>{if(!Ne())return;E(Date.now());const c=setInterval(()=>E(Date.now()),1e3);i.onCleanup(()=>clearInterval(c))});const z=()=>{const c=b();return c?yt(v(),c)[0]():void 0},Z=()=>{const c=b();return c?$t(c)[0]():void 0},le=()=>{const c=b();return c?Wt(c)[0]():!1},ee=()=>{const c=b();return c?Ee(c)[0]():void 0},ce=()=>{const c=b();return c?Y(c)[0]():void 0};i.createEffect(()=>{const c=v(),M=b(),R=d();M&&i.untrack(()=>{we(R),dt(c,M,R,!0),Pe(M,R,!1),Te(M,R,!1).then(()=>{t.signal.aborted||w(Date.now())})})});const de=()=>z()?.mode??Fe()?.mode??"auto",De=()=>mt.find(c=>c.id===de())??mt[1],ge=()=>{const c=b();return c?xt(c):void 0},Ce=()=>{const c=b();return c?X(c,z()):"Claude"},ue=()=>Cn(z()?.autoCompactWindow??ge()?.autoCompactWindow),P=()=>{const c=ee()?.status;return c==="unauthenticated"||c==="expired"},k=()=>{const c=z();return c?.busy?"busy":ce()?.active||P()?"warning":c?.lastError?"error":c?.connected?"connected":"idle"},D=()=>{const c=z();return c?.busy?"Running":ce()?.active?"Signing in":P()?"Sign in required":c?.lastError?"Error":c?.connected?"Connected":"Standby"},I=()=>{const c=ge()?.configDir,M=ee()?.accountEmail;return`${Ce()} — ${D()}${M?` · ${M}`:""}${c?` (${c})`:""}`},K=()=>l()??z()?.lastError??null,te=()=>P()||ce()?.active?null:Xr(Z()?.credentialExpiresAt??ee()?.credentialExpiresAt,y()),Mt=async c=>{const M=b();if(!M||o()!==null||de()===c)return;const R=v(),ae=d();_(null),a(c);const $e=J(R,M),ne=je($e);try{const oe=await m().setMode({sessionID:R,profileId:M,mode:c},B(ae));Be(R,M,oe,ne),Fe()?.remember&&Pt(ae)}catch(oe){_(U(oe))}finally{a(null)}},At=()=>z()?.chrome??!1,Ue=()=>z()?.codeModeEnabled??Fe()?.codeMode??!0,Xt=()=>z()?.relayedToolCount??0,qn=async c=>{const M=b();if(!M||s()!==null||Ue()===c)return;const R=v(),ae=d();_(null),u(c);const $e=J(R,M),ne=je($e);try{const oe=await m().setCodeMode({sessionID:R,profileId:M,enabled:c},B(ae));Be(R,M,oe,ne),Fe()?.remember&&Pt(ae)}catch(oe){_(U(oe))}finally{u(null)}},zn=async()=>{const c=b();if(!c||p())return;const M=v(),R=d();_(null),f(!0);const ae=J(M,c),$e=je(ae);try{const ne=await m().resetSession({sessionID:M,profileId:c},B(R));Be(M,c,ne,$e),t.toast.show({title:`${X(c,ne)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(ne){_(U(ne))}finally{f(!1)}},Ln=async c=>{const M=b();if(M){_(null);try{await m().stopBackgroundTask({sessionID:v(),profileId:M,taskId:c},B(d()))}catch(R){_(U(R))}}},jn=async c=>{const M=b();if(M){_(null);try{await m().backgroundTask({sessionID:v(),profileId:M,taskId:c},B(d()))}catch(R){_(U(R))}}},En=()=>{const c=b();!c||le()||Te(c,d(),!0).then(()=>{t.signal.aborted||w(Date.now())})},Zt=`${r}-mode`,en=`${r}-mode-hint`,Rn=`${r}-codemode-hint`;return(()=>{var c=Pr(),M=c.firstChild,R=M.firstChild,ae=R.firstChild,$e=ae.nextSibling,ne=R.nextSibling,oe=ne.firstChild,We=M.nextSibling,tn=We.firstChild,Bn=tn.firstChild,qt=tn.nextSibling,nn=qt.nextSibling,zt=We.nextSibling,rn=zt.firstChild,Tn=rn.nextSibling,Lt=zt.nextSibling,an=Lt.firstChild,On=an.firstChild,ut=On.nextSibling,Fn=ut.firstChild,Nn=an.nextSibling,on=Lt.nextSibling,jt=on.firstChild;return e.insert($e,Ce),e.insert(ne,e.createComponent(i.Show,{get when(){return ee()?.subscriptionType},children:x=>(()=>{var A=fn();return e.insert(A,x),A})()}),oe),e.insert(oe,ue),e.insert(c,e.createComponent(i.Show,{get when(){return b()},children:x=>e.createComponent(It,{get profileId(){return x()},get directory(){return d()}})}),We),e.insert(c,e.createComponent(i.Show,{get when(){return K()},children:x=>(()=>{var A=Ir(),N=A.firstChild,O=N.nextSibling;return e.insert(N,e.createComponent(t.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(O,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),We),e.insert(c,e.createComponent(i.Show,{get when(){return te()},children:x=>(()=>{var A=Dr(),N=A.firstChild,O=N.nextSibling;return e.insert(N,e.createComponent(t.ui.Icon,{name:"warning",size:"small"})),e.insert(O,x),e.effect(()=>e.setAttribute(A,"title",x())),A})()}),We),e.setAttribute(Bn,"id",Zt),e.setAttribute(qt,"aria-labelledby",Zt),e.insert(qt,e.createComponent(i.For,{each:mt,children:x=>{const A=()=>de()===x.id,N=()=>o()===x.id;return(()=>{var O=un(),Me=O.firstChild;return O.$$click=()=>{Mt(x.id)},e.setAttribute(O,"aria-describedby",en),e.insert(Me,()=>x.label),e.insert(O,e.createComponent(i.Show,{get when(){return!N()},get fallback(){return e.createComponent(t.ui.Loader,{size:"small"})},get children(){return e.createComponent(i.Show,{get when(){return A()},get children(){var F=dn();return e.insert(F,e.createComponent(t.ui.Icon,{name:"check-small",size:"small"})),F}})}}),null),e.effect(F=>{var j=A(),V=o()!==null;return j!==F.e&&e.setAttribute(O,"aria-pressed",F.e=j),V!==F.t&&(O.disabled=F.t=V),F},{e:void 0,t:void 0}),O})()}})),e.setAttribute(nn,"id",en),e.insert(nn,()=>De().detail),e.insert(rn,e.createComponent(t.ui.Switch,{get label(){return e.memo(()=>!!(Xt()>0&&Ue()))()?`OpenCode tools (${Xt()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return Ue()},onChange:x=>{qn(x)},get disabled(){return s()!==null}})),e.setAttribute(Tn,"id",Rn),e.insert(zt,e.createComponent(i.Show,{get when(){return At()},get children(){var x=Sr(),A=x.firstChild;return e.insert(x,e.createComponent(t.ui.Icon,{name:"check-small",size:"small"}),A),x}}),null),e.insert(c,e.createComponent(i.Show,{get when(){return h().length>0},get children(){var x=_r(),A=x.firstChild,N=A.firstChild,O=N.firstChild,Me=N.nextSibling;return A.$$click=()=>H(!T()),e.insert(Me,()=>Nr(h())),e.insert(x,e.createComponent(i.Show,{get when(){return T()},get children(){var F=xr();return e.insert(F,e.createComponent(i.For,{get each(){return q()},children:j=>(()=>{var V=qr(),ke=V.firstChild,Ae=ke.firstChild,He=Ae.nextSibling;return e.insert(ke,e.createComponent(t.ui.Loader,{size:"small"}),Ae),e.insert(Ae,(()=>{var W=e.memo(()=>j.kind==="task");return()=>W()?j.description??"Background task":j.label})()),e.insert(He,()=>Wr($()-j.startedAt),null),e.insert(He,(()=>{var W=e.memo(()=>j.tools>0);return()=>W()?` · ${j.tools} ${j.tools===1?"tool":"tools"}`:""})(),null),e.insert(ke,e.createComponent(i.Show,{get when(){return j.backgroundable},get children(){var W=Mr();return W.$$click=()=>{jn(j.id)},e.effect(()=>e.setAttribute(W,"title",j.kind==="task"?"Move this command to the background: Claude is free again and the command keeps running":"Move this subagent to the background: Claude is free again and the subagent keeps working")),W}}),null),e.insert(ke,e.createComponent(i.Show,{get when(){return j.stoppable},get children(){var W=Ar();return W.$$click=()=>{Ln(j.id)},e.effect(()=>e.setAttribute(W,"title",j.kind==="task"?"Stop this command":"Stop this subagent")),W}}),null),e.insert(V,e.createComponent(i.Show,{get when(){return j.lastAction},children:W=>(()=>{var Et=zr();return e.insert(Et,W),e.effect(()=>e.setAttribute(Et,"title",W())),Et})()}),null),e.effect(()=>e.setAttribute(Ae,"title",j.description??j.label)),V})()})),F}}),null),e.effect(F=>{var j=T(),V=T();return j!==F.e&&e.setAttribute(A,"aria-expanded",F.e=j),V!==F.t&&e.setAttribute(O,"data-open",F.t=V),F},{e:void 0,t:void 0}),x}}),Lt),ut.$$click=En,e.insert(ut,e.createComponent(i.Show,{get when(){return le()},get fallback(){return e.createComponent(t.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(t.ui.Loader,{size:"small"})}}),Fn),e.insert(Nn,e.createComponent(i.Show,{get when(){return Z()},get fallback(){return(()=>{var x=hn();return e.insert(x,()=>le()?"Loading quota...":"Click Refresh to load quota."),x})()},children:x=>e.createComponent(i.Show,{get when(){return e.memo(()=>!x().error)()&&x().buckets.length>0},get fallback(){return(()=>{var A=hn();return e.insert(A,()=>x().error??"No quota data available."),A})()},get children(){return[e.createComponent(i.For,{get each(){return x().buckets},children:A=>{const N=Math.max(0,Math.min(100,Math.round(A.usedPercent))),O=Yr(N),Me=gt(A.resetLabel);return(()=>{var F=Er(),j=F.firstChild,V=j.firstChild,ke=V.firstChild,Ae=j.nextSibling,He=Ae.firstChild;return e.insert(V,()=>A.label,ke),e.insert(ke,`${N}% used`),e.insert(j,e.createComponent(i.Show,{when:Me,get children(){var W=jr();return e.insert(W,Me),W}}),null),e.setAttribute(He,"data-tone",O),e.setStyleProperty(He,"width",`${N}%`),F})()}}),e.createComponent(i.Show,{get when(){return x().activity.length>0},get children(){var A=Lr();return e.insert(A,e.createComponent(i.For,{get each(){return x().activity},children:N=>(()=>{var O=Rr();return e.insert(O,()=>Sn(N)),O})()})),A}})]}})})),e.insert(on,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{zn()},children:"Reset session"}),jt),e.insert(jt,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{n.close(),Dt()},children:"Add profile"}),null),e.insert(jt,e.createComponent(t.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{n.close(),Jt()},children:"Manage"}),null),e.effect(x=>{var A=I(),N=k(),O=le();return A!==x.e&&e.setAttribute(M,"title",x.e=A),N!==x.t&&e.setAttribute(ae,"data-state",x.t=N),O!==x.a&&(ut.disabled=x.a=O),x},{e:void 0,t:void 0,a:void 0}),c})()}const An=n=>{const[r]=i.untrack(()=>wt(n)),[o]=i.untrack(()=>$t(n)),a=r(),s=o(),u=!!(a&&a.windows.length>0);if(s&&!s.error&&s.buckets.length>0&&(!u||s.fetchedAt>=a.at))return{percent:Math.max(...s.buckets.map(p=>p.usedPercent)),lines:s.buckets.map(p=>{const f=gt(p.resetLabel);return`${p.label}: ${Math.round(p.usedPercent)}% used${f?`, ${f}`:""}`})};if(a&&a.windows.length>0)return{percent:Math.max(...a.windows.map(p=>p.usedPercent)),lines:a.windows.map(p=>{const f=Jr[p.name]??p.name.replace(/_/g," "),l=p.resetLabel?gt(p.resetLabel):"";return`${f}: ${p.usedPercent}% used${l?`, ${l}`:""}`})}};t.add(fe.ComposerPill,{id:"controls",order:1e3,show(n){const r=n.screen.composer.model()?.providerID;if(!ct(r))return;const o=n.session.id,a=n.session.directory,[s]=i.untrack(()=>yt(o,r)),[u]=i.untrack(()=>Ee(r)),[p]=i.untrack(()=>Y(r));xn(o,r,a);const f=s(),l=u(),_=p(),y=f?.mode??Fe()?.mode??"auto",w=X(r,f),S=l?.status==="unauthenticated"||l?.status==="expired",[b]=i.untrack(()=>ot(o,r));i.untrack(()=>Ut(o,r,a));const v=Ur(b()),d=v?`${v} · ${vn[y]}`:vn[y];let h,$="Standby";f?.busy?(h="success",$="Running"):_?.active?(h="warning",$="Signing in..."):S?(h="warning",$="Sign in required"):f?.lastError?(h="danger",$="Error"):f?.connected&&(h="success",$="Connected");const E=`${w} — ${$}`,q=An(r);if(!q)return{icon:"brain",label:d,title:E,tone:h};const T=Math.min(100,Math.max(0,Math.round(q.percent/Xe)*Xe)),H=q.percent>=90?"danger":q.percent>=75?"warning":void 0;return{icon:t.icons[`quota${T}`]??"brain",label:q.percent>=75?`${Math.round(q.percent)}% · ${d}`:d,title:`${E}
${q.lines.join(`
`)}`,tone:H??h}},menu:n=>Mn(n)});const Yt=async n=>{const r=t.screen.current()?.composer.model()?.providerID;if(ct(r))return r;const o=await we(n)??L()??[];if(o.length!==0)return o.length===1?o[0].id:i.runWithOwner(g,()=>t.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return t.add(fe.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:n=>{const r=typeof n=="string"?n.trim():"";Dt(r||void 0)}})),t.add(fe.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{Jt()}})),t.add(fe.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const n=ie();if(!n){t.toast.show({title:"No active session to reset",variant:"default"});return}const r=await Yt(n.directory);if(!r)return;const o=J(n.sessionID,r),a=je(o);try{const s=await m().resetSession({sessionID:n.sessionID,profileId:r},B(n.directory));Be(n.sessionID,r,s,a),t.toast.show({title:`${X(r,s)} session reset`,variant:"success"})}catch(s){t.toast.show({title:"Failed to reset Claude session",description:U(s),variant:"error"})}}})),t.add(fe.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const n=ie(),r=await Yt(n?.directory);if(!r){t.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=X(r,void 0),a=t.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const s=await Te(r,n?.directory,!0);if(!s||t.signal.aborted)return;t.toast.show({title:s.error?`${o} quota error`:`${o} Quota & Resets`,description:ei(s),variant:s.error?"error":"default",duration:1e4})}catch(s){t.toast.show({title:`${o} quota error`,description:U(s),variant:"error"})}finally{a.dismiss()}}})),t.add(fe.Command,()=>({id:"refresh-models",title:"Claude Multiuser: Refresh Models",section:"model",slash:{name:"claude-refresh-models"},run:async()=>{const n=t.toast.show({title:"Refreshing Claude models...",variant:"loading",persistent:!0});try{const{profiles:r}=await m().refreshModels({},B(ie()?.directory));if(t.signal.aborted)return;t.toast.show({title:r.some(o=>!o.updated)?"Some Claude models weren't refreshed":"Claude models refreshed",description:Zr(r),variant:"default",duration:1e4})}catch(r){t.toast.show({title:"Couldn't refresh the models",description:U(r),variant:"error"})}finally{n.dismiss()}}})),()=>{for(const n of Kt)try{n()}catch{}for(const n of me.values())try{n.dismiss()}catch{}me.clear(),ye.clear(),pe.clear(),xe.clear(),qe.clear(),ze.clear(),Ze.clear(),et.clear(),tt.clear(),ve.clear(),ht.clear(),se.clear(),rt.clear(),bt.clear(),Le.clear(),_e.clear(),be.clear(),it.clear()}}});e.delegateEvents(["click"]);exports.default=ai;
