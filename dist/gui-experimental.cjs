"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),a=require("solid-js"),$e=require("@opencode/plugin/gui"),zn=require("@opencode/plugin/rpc"),W={anyOf:[{type:"string"},{type:"null"}]},vn={anyOf:[{type:"number"},{type:"null"}]},tn={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:vn,resetLabel:W},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},bn={type:"string",enum:["auto","accept-edits","default","plan"]},Ln={type:"string",enum:["default","discovered","config","custom"]},En={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},Ve={type:"object",properties:{status:En,accountEmail:W,subscriptionType:W,credentialExpiresAt:W,checkedAt:vn,message:W},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Ue={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Ln,removable:{type:"boolean"},auth:Ve},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},jn={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Rn={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Bn={type:"object",properties:{profileId:{type:"string"},status:Rn,auth:Ve,authUrl:W,commandHint:W,message:W},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},qt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Tn={type:"object",properties:{id:{type:"string"},kind:{type:"string",enum:["subagent","task"]},label:{type:"string"},description:{type:"string"},startedAt:{type:"number"},tools:{type:"number"},lastAction:{type:"string"},background:{type:"boolean"}},required:["id","kind","label","startedAt","tools"],additionalProperties:!1},nn={type:"array",items:Tn},rn={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},We={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:bn,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:W,autoCompactWindow:{type:"number"},lastError:W},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},On={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Fn={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Nn={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:On},activity:{type:"array",items:Fn},credentialExpiresAt:W,error:W},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Un=zn.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Ue}},required:["profiles"],additionalProperties:!1}},getState:{input:qt,output:We},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:bn},required:["sessionID","profileId","mode"],additionalProperties:!1},output:We},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:We},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:We},resetSession:{input:qt,output:We},getActivity:{input:qt,output:{type:"object",properties:{items:nn},required:["items"],additionalProperties:!1}},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:rn},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:rn},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Nn},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[tn,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Ue,profiles:{type:"array",items:Ue},auth:Ve},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Ue}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:Ve},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Bn},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Ue},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:jn,authUrl:W,commandHint:W,message:W},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:Ve},required:["profileId","auth"],additionalProperties:!1}},activityChanged:{schema:{type:"object",properties:{profileId:{type:"string"},sessionID:{type:"string"},items:nn},required:["profileId","sessionID","items"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:tn},required:["profileId"],additionalProperties:!1}}}});var Wn=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),Hn=e.template("<div class=clm-loading-row><span>Loading settings..."),Qn=e.template("<div class=clm-loading-row><span>Couldn't load the settings: "),zt=e.template("<div class=clm-switch-group>"),Kn=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),Vn=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),Gn=e.template("<div role=group class=clm-mode-grid>"),Yn=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent uses Plan unless you picked a mode in that chat."),Jn=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),an=e.template("<span class=clm-check-icon aria-hidden=true>"),on=e.template("<button type=button class=clm-seg-btn><span>"),Lt=e.template("<p class=clm-auth-sub>"),He=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Xn=e.template("<div class=clm-code-row>"),Qe=e.template("<div class=clm-auth-actions>"),Zn=e.template("<div class=clm-auth-box>"),er=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),tr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),nr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),ct=e.template("<div class=clm-dlg-footer>"),sn=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),ln=e.template("<div class=clm-dlg>"),rr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),ir=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),ar=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),or=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),sr=e.template("<p class=clm-field-error>"),lr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),cr=e.template('<p class="clm-field-hint clm-mono">'),dr=e.template("<div class=clm-profile-list>"),ur=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),pr=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),cn=e.template("<p class=clm-field-hint>"),mr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),dn=e.template("<span class=clm-chip>"),gr=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: on in this chat'),fr=e.template("<div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Running now</span></div><div class=clm-activity-list>"),hr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),vr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),br=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),yr=e.template("<div class=clm-activity-row><div class=clm-activity-top><span class=clm-activity-label></span><span class=clm-activity-stats>"),wr=e.template('<span class="clm-activity-action clm-mono">'),un=e.template("<p class=clm-hint>"),Cr=e.template("<div class=clm-usage-footer>"),$r=e.template("<span class=clm-usage-reset>"),Sr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),xr=e.template("<span>");const Ke=1e4,kr=4e5,_r=10080*60*1e3,Pr=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,Ir=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),pn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},dt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}];function Dr(n){const w=Math.max(0,Math.floor(n/1e3));if(w<60)return`${w}s`;const x=Math.floor(w/60);return x<60?`${x}m ${w%60}s`:`${Math.floor(x/60)}h ${x%60}m`}function N(n){if(n instanceof Error)return n.message;if(typeof n=="string")return n;if(n&&typeof n=="object"){const w=n.message;if(typeof w=="string"&&w.trim().length>0)return w}try{const w=JSON.stringify(n);return w===void 0?String(n):w}catch{return String(n)}}function Mr(n){return!!(n&&n.startsWith("claude")&&n!=="claude-agent")}function Ar(n){const w=/^claude(\d+)$/.exec(n);return w?`Claude ${w[1]}`:n==="claude"?"Claude":n}function mn(n){const x=n.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(x.length===0)return"";let f;return x[0]==="claude"?x.length===1?f="claude":x.length===2&&/^\d+$/.test(x[1])?f=`claude${x[1]}`:f=x.join("-"):x[0].startsWith("claude")?f=x.join("-"):f=`claude-${x.join("-")}`,f.slice(0,48).replace(/-+$/,"")}function gn(n,w,x){const f=n.trim();return f?f==="claude"||f==="claude-agent"?`ID "${f}" is reserved so the built-in Claude Agent remains untouched.`:w.some(z=>z.id===f)?`A Claude profile with ID "${f}" already exists.`:Ir.has(f)||x.has(f)?`ID "${f}" conflicts with a built-in OpenCode provider.`:f.length<2||f.length>48?"Profile ID must be between 2 and 48 characters.":Pr.test(f)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function fn(n,w,x){const f=n.trim()||"claude-custom",z=f.startsWith("claude")?`.${f}`:`.claude-${f}`;for(const ee of w){const H=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(ee.configDir);if(H&&H[1])return`${H[1]}${H[2]}${z}`}return x==="windows"?`~\\${z}`:`~/${z}`}function hn(n){const w=typeof n=="number"&&Number.isFinite(n)&&n>0?n:kr;return w>=1e3?`${Math.round(w/1e3)}k`:String(w)}function qr(n){const w=n.trim().replace(/^resets\s+/i,"");if(!w)return"";let x="";try{x=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(x){const f=` (${x})`;if(w.toLowerCase().endsWith(f.toLowerCase()))return w.slice(0,-f.length).trim()}return w}function ut(n){const w=qr(n);return w?`resets ${w}`:""}const Ge=5;function zr(n){const w='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(n<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${w}</svg>`;if(n>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${w}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const x=2.375,f=2*Math.PI*x,z=(n/100*f).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${w}<circle cx="8" cy="8" r="${x}" fill="none" stroke="currentColor" stroke-width="${2*x}" stroke-dasharray="${z} ${f.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const Lr=Object.fromEntries(Array.from({length:100/Ge+1},(n,w)=>[`quota${w*Ge}`,zr(w*Ge)])),Er={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function jr(n){return n>=90?"low":n>=75?"warn":"ok"}function yn(n){const w=n.requests.toLocaleString("en-US"),x=n.sessions.toLocaleString("en-US"),f=n.sessions===1?"session":"sessions";return`${n.window}: ${w} req · ${x} ${f}`}function Rr(n,w){if(!n)return null;const x=Date.parse(n);if(!Number.isFinite(x))return null;const f=x-w;if(f>_r)return null;if(f<=0)return"Claude credentials expired. Sign in again to continue.";const z=Math.max(1,Math.ceil(f/6e4)),ee=Math.floor(z/1440),H=Math.ceil(z/60),ge=ee>=1?`${ee} ${ee===1?"day":"days"}`:H>=1?`${H} ${H===1?"hour":"hours"}`:`${z}m`,Me=new Date(x).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${ge} (${Me}).`}function Br(n){if(n.error)return n.error;const w=n.buckets.map(x=>{const f=Math.max(0,Math.min(100,Math.round(x.remainingPercent))),z=ut(x.resetLabel);return`${x.label}: ${f}% left${z?` · ${z}`:""}`});return n.activity.length>0&&w.push(n.activity.map(yn).join(" · ")),w.length>0?w.join(`
`):"No quota data available."}function Tr(n){switch(n){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function Or(n){switch(n){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function Fr(n){return n==="starting"||n==="awaiting_browser"||n==="awaiting_code"||n==="verifying"}function Et(n){switch(n){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const Nr=`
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
`,Ur=$e.Plugin.define({icons:Lr,setup(n){n.add($e.Style,Nr);const w=a.getOwner(),x=(t,r)=>a.runWithOwner(w,()=>n.dialogs.open(t,r)),f=()=>n.client.rpc(Un),[z,ee]=a.createSignal(void 0);let H=null,ge=0,Me=0;const Se=new Map,xe=new Set,Ae=new Set,qe=new Map,Ye=new Map,Je=new Map,Xe=new Map,fe=new Map,pt=new Map,mt=new Map,Ze=new Set,re=new Map,et=new Map,gt=new Map,ze=new Set,ke=new Set,he=new Map,tt=new Map,ve=new Map,le=new Map,G=(t,r)=>`${t}\0${r}`,Le=t=>{const r=(Ye.get(t)??0)+1;return Ye.set(t,r),r},ft=(t,r)=>{const s=G(t,r);let i=Se.get(s);return i||(i=a.createSignal(void 0),Se.set(s,i)),i},ht=t=>{let r=mt.get(t);return r||(r=a.createSignal(void 0),mt.set(t,r)),r},jt=new Map,nt=new Set,rt=(t,r)=>{const s=G(t,r);let i=jt.get(s);return i||(i=a.createSignal([]),jt.set(s,i)),i},Rt=(t,r,s,i=!1)=>{const o=G(t,r);!t||!i&&nt.has(o)||(nt.add(o),f().getActivity({sessionID:t,profileId:r},R(s)).then(d=>{n.signal.aborted||rt(t,r)[1](d.items)}).catch(()=>{nt.delete(o)}))},vt=t=>{let r=fe.get(t);return r||(r=a.createSignal(void 0),fe.set(t,r)),r},Bt=t=>{let r=pt.get(t);return r||(r=a.createSignal(!1),pt.set(t,r)),r},Ee=t=>{let r=et.get(t);return r||(r=a.createSignal(void 0),et.set(t,r)),r},bt=t=>{let r=gt.get(t);return r||(r=a.createSignal(!1),gt.set(t,r)),r},Y=t=>{let r=tt.get(t);return r||(r=a.createSignal(void 0),tt.set(t,r)),r},je=(t,r)=>{const[,s]=Ee(t);ze.add(t),he.delete(t),s(r)},it=t=>{for(const r of t)r.auth&&je(r.id,r.auth)},Tt=t=>{ze.delete(t),he.delete(t),et.get(t)?.[1](void 0),tt.get(t)?.[1](void 0),fe.get(t)?.[1](void 0),mt.get(t)?.[1](void 0),Ze.delete(t),le.get(t)?.dismiss(),le.delete(t);const r=`\0${t}`;for(const s of xe)s.endsWith(r)&&xe.delete(s);for(const s of Se.keys())s.endsWith(r)&&Se.get(s)?.[1](void 0)},R=t=>({...t?{location:{directory:t}}:{},signal:n.signal}),ie=()=>{const t=n.sessions.current();if(!t)return;const r=t.directory??t.location?.directory;return{sessionID:t.id,directory:r}},yt=()=>{const t=new Set,r=[],s=n.sessions.current()?.server;s&&(t.add(s.id),r.push(s));for(const i of n.servers.list()){if(t.has(i))continue;const o=n.servers.get(i);o?.builtin&&(t.add(i),r.push(o))}if(r.length===0)for(const i of n.servers.list()){const o=n.servers.get(i);if(o){r.push(o);break}}return r},at=async t=>{const r=yt(),s=n.sessions.current()?.location,i=[];t&&i.push({directory:t}),s&&s.directory!==t&&i.push(s),i.length===0&&i.push(void 0),await Promise.all(r.flatMap(o=>i.map(async d=>{try{o.data.location.provider.invalidate(d),o.data.location.model.invalidate(d),await Promise.all([o.data.location.provider.sync(d),o.data.location.model.sync(d)])}catch{}})))},be=(t,r=!1)=>{const s=a.untrack(z);if(!r&&s!==void 0)return Promise.resolve(s);if(n.signal.aborted)return Promise.resolve(void 0);if(!r&&H)return H;if(!r&&ge>0&&Date.now()-ge<Ke)return Promise.resolve(void 0);const i=++Me,o=f().listProfiles({},R(t)).then(d=>n.signal.aborted||i!==Me?a.untrack(z):(ge=0,ee(d.profiles),it(d.profiles),d.profiles)).catch(()=>{i===Me&&(ge=Date.now())}).finally(()=>{H===o&&(H=null)});return H=o,o},ot=t=>{if(!t)return!1;const r=z();return r===void 0?Mr(t):r.some(s=>s.id===t)},wt=t=>z()?.find(r=>r.id===t),J=(t,r)=>{if(r?.profileName)return r.profileName;const s=wt(t);return s?.name?s.name:Ar(t)},Re=(t,r,s,i)=>{const o=G(t,r);if(i!==void 0){const p=Je.get(o)??0;if(i<p)return;Je.set(o,i)}else Je.set(o,Ye.get(o)??0);const[,d]=ft(t,r);xe.add(o),qe.delete(o),d(s)},st=(t,r,s,i=!1)=>{if(!t||!r||n.signal.aborted)return Promise.resolve();const o=G(t,r);if(!i){if(xe.has(o)||Ae.has(o))return Promise.resolve();const m=qe.get(o);if(m!==void 0&&Date.now()-m<Ke)return Promise.resolve()}const d=Le(o);Ae.add(o);const p=f().getState({sessionID:t,profileId:r},R(s)).then(m=>{n.signal.aborted||Re(t,r,m,d)}).catch(()=>{qe.set(o,Date.now())}).finally(()=>{Ae.delete(o)});return Xe.set(o,p),p.finally(()=>{Xe.get(o)===p&&Xe.delete(o)}),p},_e=(t,r,s=!1)=>{if(n.signal.aborted)return Promise.resolve(void 0);const i=t??"*";if(!s){if(t&&ze.has(t)||ke.has(i))return Promise.resolve(void 0);const o=he.get(i);if(o!==void 0&&Date.now()-o<Ke)return Promise.resolve(void 0)}return ke.add(i),t&&bt(t)[1](!0),f().getAuthStatus({...t?{profileId:t}:{},...s?{force:!0}:{}},R(r)).then(o=>{if(!n.signal.aborted){he.delete(i);for(const d of o.statuses)je(d.profileId,d.auth);return o}}).catch(()=>{he.set(i,Date.now())}).finally(()=>{ke.delete(i),t&&bt(t)[1](!1)})},wn=(t,r,s)=>{if(!t||!r)return;const i=G(t,r),o=!xe.has(i)&&!Ae.has(i)&&(()=>{const p=qe.get(i);return p===void 0||Date.now()-p>=Ke})(),d=!ze.has(r)&&!ke.has(r)&&!ke.has("*")&&(()=>{const p=he.get(r);return p===void 0||Date.now()-p>=Ke})();Ze.has(r)||(Ze.add(r),queueMicrotask(()=>{f().getLiveQuota({profileId:r},R(s)).then(p=>{const[m,l]=ht(r);p.live&&p.live.windows.length>0&&(!m()||p.live.at>m().at)&&l(p.live)}).catch(()=>Ze.delete(r))})),!(!o&&!d)&&queueMicrotask(()=>{a.untrack(()=>{be(s),o&&st(t,r,s,!1),d&&_e(r,s,!1)})})},Be=(t,r,s=!1)=>{if(!t||n.signal.aborted)return Promise.resolve(void 0);const i=re.get(t);if(i&&!s)return i;const[,o]=vt(t),[,d]=Bt(t);d(!0);const p=f().getUsage({profileId:t,force:s},R(r)).then(m=>{if(!n.signal.aborted)return re.get(t)===p&&o(m),m}).catch(m=>{if(n.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:N(m)};return re.get(t)===p&&o(l),l}).finally(()=>{re.get(t)===p&&(re.delete(t),d(!1))});return re.set(t,p),p},Ot=async(t,r)=>{const s=ie(),i=r??s?.directory,o=[_e(t,i,!0),be(i,!0),Be(t,i,!0)],d=new Set;s&&(d.add(s.sessionID),o.push(st(s.sessionID,t,i,!0)));const p=`\0${t}`;for(const m of Se.keys()){if(!m.endsWith(p))continue;const l=m.slice(0,-p.length);!l||d.has(l)||(d.add(l),o.push(st(l,t,i,!0)))}await Promise.all(o)},Ct=async(t,r)=>{const s=n.screen.current();if(!s)return!1;const i=()=>{const o=s.composer.model(),d=n.sessions.current()?.server??yt()[0],p=r?{directory:r}:n.sessions.current()?.location,l=(d?.data.location.model.list(p)??[]).filter(v=>v.providerID===t),M=[];o?.modelID&&l.some(v=>(v.modelID??v.id)===o.modelID)&&M.push(o.modelID);for(const v of l){const b=v.modelID??v.id;b&&!M.includes(b)&&M.push(b)}for(const v of["claude-opus-5-5","claude-sonnet-5-5"])M.includes(v)||M.push(v);for(const v of M)if(s.composer.setModel({providerID:t,modelID:v}))return!0;return!1};return i()?!0:(await at(r),i())},Ft=async(t,r)=>{const[s,i]=Y(t),o=a.untrack(s);o&&i({...o,cancelling:!0});try{await f().cancelLogin({profileId:t},R(r))}catch(d){n.toast.show({title:"Failed to cancel sign-in",description:N(d),variant:"error"})}finally{const d=a.untrack(s);d&&d.cancelling&&i({...d,cancelling:!1})}},Cn=async(t,r,s)=>{const i=r.trim();if(!i)return!1;const[o,d]=Y(t),p=a.untrack(o);p&&d({...p,submittingCode:!0});try{const m=await f().submitLoginCode({profileId:t,code:i},R(s));if(!m.submitted){const l=a.untrack(o);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return m.submitted}catch(m){const l=a.untrack(o);return l&&d({...l,submittingCode:!1,message:N(m)}),!1}finally{const m=a.untrack(o);m&&m.submittingCode&&d({...m,submittingCode:!1})}},$n=t=>{const[r,s]=Y(t),i=a.untrack(r);i&&!i.active&&s(void 0)},Te=(t,r,s)=>{if(n.signal.aborted)return Promise.resolve(void 0);const i=ve.get(t);if(i)return i;const o=J(t,void 0),[,d]=Y(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),le.get(t)?.dismiss();const p=n.toast.show({title:`Signing in to ${o}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{Ft(t,r)}}]});le.set(t,p);const m=f().loginProfile({profileId:t},R(r)).then(async l=>{if(!n.signal.aborted){if(je(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Ot(l.profileId,r),n.signal.aborted)return l;n.toast.show({title:`${J(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?n.toast.show({title:`${J(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?n.toast.show({title:`${J(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):n.toast.show({title:l.status==="timeout"?`${J(l.profileId,void 0)} sign-in timed out`:`${J(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(n.signal.aborted)return;const M=N(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:M,submittingCode:!1,cancelling:!1}),n.toast.show({title:`${o} sign-in failed`,description:M,variant:"error"})}).finally(()=>{ve.get(t)===m&&ve.delete(t),le.get(t)===p&&le.delete(t),p.dismiss()});return ve.set(t,m),m},Nt=[],Pe=f().events;Pe?.on&&Nt.push(Pe.on("profilesChanged",t=>{const r=t?.data;r&&(ge=0,ee(r.profiles),it(r.profiles),r.reason==="removed"&&Tt(r.profileId),at(ie()?.directory))},{signal:n.signal}),Pe.on("loginProgress",t=>{const r=t?.data;if(!r)return;const[s,i]=Y(r.profileId),o=a.untrack(s),d=Fr(r.phase),p=r.authUrl??(r.phase==="awaiting_browser"||r.phase==="awaiting_code"||r.phase==="verifying"?o?.authUrl??null:null);i({profileId:r.profileId,active:d,phase:r.phase,authUrl:p,commandHint:r.commandHint??(r.phase==="tty_required"?o?.commandHint??null:null),message:r.message,submittingCode:d?o?.submittingCode??!1:!1,cancelling:d?o?.cancelling??!1:!1}),r.phase==="authenticated"&&!ve.has(r.profileId)&&Ot(r.profileId,ie()?.directory)},{signal:n.signal}),Pe.on("authChanged",t=>{const r=t?.data;r&&(je(r.profileId,r.auth),r.auth.status==="authenticated"&&!ve.has(r.profileId)&&fe.get(r.profileId)?.[0]()?.error&&Be(r.profileId,ie()?.directory,!0))},{signal:n.signal}),Pe.on("activityChanged",t=>{const r=t?.data;!r?.sessionID||!r.profileId||!Array.isArray(r.items)||(nt.add(G(r.sessionID,r.profileId)),rt(r.sessionID,r.profileId)[1](r.items))},{signal:n.signal}),Pe.on("usageChanged",t=>{const r=t?.data?.profileId,s=t?.data?.live;if(r&&s&&s.windows.length>0){const[i,o]=ht(r);(!i()||s.at>=i().at)&&o(s)}!r||!fe.has(r)||re.has(r)||f().getUsage({profileId:r,cachedOnly:!0},R(ie()?.directory)).then(i=>{if(n.signal.aborted||i.error||i.buckets.length===0||re.has(r))return;const o=fe.get(r);!o||i.fetchedAt<(o[0]()?.fetchedAt??0)||o[1](i)}).catch(()=>{})},{signal:n.signal})),queueMicrotask(()=>{be(),$t()});const[Oe,Ut]=a.createSignal(void 0);function $t(t){return f().getChatDefaults({},R(t)).then(r=>{n.signal.aborted||Ut(r)}).catch(()=>{})}function Sn(t){const[r,s]=a.createSignal(void 0),[i,o]=a.createSignal(!1),[d,p]=a.createSignal(null),m=`clm-defaults-${Math.random().toString(36).slice(2,8)}`,l=()=>{p(null),f().getChatDefaults({},R(t.directory)).then(v=>{n.signal.aborted||s(v)}).catch(v=>{n.signal.aborted||p(N(v))})};l();const M=async v=>{if(!i()){o(!0);try{const b=await f().setChatDefaults(v,R(t.directory));n.signal.aborted||(s(b),Ut(b))}catch(b){n.toast.show({title:"Couldn't save the settings",description:N(b),variant:"error"})}finally{o(!1)}}};return(()=>{var v=Wn();return v.firstChild,e.insert(v,e.createComponent(a.Show,{get when(){return r()},get fallback(){return e.createComponent(a.Show,{get when(){return d()},get fallback(){return(()=>{var b=Hn(),S=b.firstChild;return e.insert(b,e.createComponent(n.ui.Loader,{size:"small"}),S),b})()},children:b=>(()=>{var S=Qn(),y=S.firstChild;return y.firstChild,e.insert(y,b,null),e.insert(S,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",onClick:l,children:"Retry"}),null),S})()})},children:b=>[(()=>{var S=zt();return e.insert(S,e.createComponent(n.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return b().codeMode},onChange:y=>{M({codeMode:y})},get disabled(){return i()}})),S})(),Kn(),(()=>{var S=Vn(),y=S.firstChild;return e.setAttribute(y,"id",`${m}-mode`),S})(),(()=>{var S=Gn();return e.setAttribute(S,"aria-labelledby",`${m}-mode`),e.insert(S,e.createComponent(a.For,{each:dt,children:y=>(()=>{var h=on(),c=h.firstChild;return h.$$click=()=>{M({mode:y.id})},e.insert(c,()=>y.label),e.insert(h,e.createComponent(a.Show,{get when(){return b().mode===y.id},get children(){var g=an();return e.insert(g,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),g}}),null),e.effect(g=>{var C=b().mode===y.id,j=i(),_=y.detail;return C!==g.e&&e.setAttribute(h,"aria-pressed",g.e=C),j!==g.t&&(h.disabled=g.t=j),_!==g.a&&e.setAttribute(h,"title",g.a=_),g},{e:void 0,t:void 0,a:void 0}),h})()})),S})(),Yn(),(()=>{var S=zt();return e.insert(S,e.createComponent(n.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return b().remember},onChange:y=>{M({remember:y})},get disabled(){return i()}})),S})(),Jn()]}),null),v})()}function St(t){const[r,s]=a.createSignal(""),[i,o]=a.createSignal(null);let d;a.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const p=()=>Ee(t.profileId)[0](),m=()=>bt(t.profileId)[0](),l=()=>Y(t.profileId)[0](),M=()=>{const h=p()?.status;return h==="unauthenticated"||h==="expired"},v=()=>{const h=l();return h?.active||h&&(h.phase==="tty_required"||h.phase==="error"||h.phase==="timeout")?!0:M()||!!(t.showWhenHealthy&&p()?.status==="authenticated")},b=async(h,c)=>{try{await n.system.copy(h),o(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!n.signal.aborted&&i()===c&&o(null)},1800)}catch(g){n.toast.show({title:"Copy failed",description:N(g),variant:"error"})}},S=async()=>{const h=r().trim();if(!h)return;await Cn(t.profileId,h,t.directory)&&s("")},y=()=>{const h=l();return h?.active?"info":h?.phase==="error"||h?.phase==="timeout"?"danger":h?.phase==="tty_required"||M()?"warning":"neutral"};return e.createComponent(a.Show,{get when(){return v()},get children(){var h=Zn();return e.insert(h,e.createComponent(a.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(a.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(a.Show,{get when(){return M()},get fallback(){return e.createComponent(a.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,j=C.firstChild;return e.insert(g,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),e.insert(j,(()=>{var _=e.memo(()=>!!p()?.accountEmail);return()=>_()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,j=C.firstChild;return e.insert(g,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(j,()=>Et(l().phase)),e.insert(C,e.createComponent(a.Show,{get when(){return l()?.message},get children(){var _=Lt();return e.insert(_,()=>l().message),_}}),null),c})(),(()=>{var c=Qe();return e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Te(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>$n(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,j=C.firstChild;return e.insert(g,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(C,e.createComponent(a.Show,{get when(){return l()?.message??p()?.message},children:_=>(()=>{var B=Lt();return e.insert(B,_),B})()}),null),c})(),(()=>{var c=Qe();return e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Te(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{_e(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,j=C.firstChild;return e.insert(g,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(j,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(a.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var g=er(),C=g.firstChild;return e.insert(C,c),e.insert(g,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="cmd"?"check-small":"copy"},onClick:()=>{b(c(),"cmd")},get children(){return i()==="cmd"?"Copied":"Copy"}}),null),g})()}),(()=>{var c=Qe();return e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{_e(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Te(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=He(),g=c.firstChild,C=g.nextSibling,j=C.firstChild;return e.insert(g,e.createComponent(n.ui.Loader,{size:"small"})),e.insert(j,()=>Et(l().phase)),e.insert(C,e.createComponent(a.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Et(l().phase)},get children(){var _=Lt();return e.insert(_,()=>l().message),_}}),null),c})(),e.createComponent(a.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var g=Qe();return e.insert(g,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>n.system.openExternal(c()),children:"Open link"}),null),e.insert(g,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="url"?"check-small":"copy"},onClick:()=>{b(c(),"url")},get children(){return i()==="url"?"Copied":"Copy"}}),null),g})()}),e.createComponent(a.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Xn();return e.insert(c,e.createComponent(n.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return r()},onInput:s,onSubmit:()=>{S()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!r().trim()},onClick:()=>{S()},children:"Submit"}),null),c}}),(()=>{var c=Qe();return e.insert(c,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{Ft(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var g=y(),C=M()||l()?.phase==="error"?"alert":void 0;return g!==c.e&&e.setAttribute(h,"data-tone",c.e=g),C!==c.t&&e.setAttribute(h,"role",c.t=C),c},{e:void 0,t:void 0}),h}})}function xn(t,r){x(s=>{const[i,o]=a.createSignal(!1),[d,p]=a.createSignal(!1),[m,l]=a.createSignal(null),M=async()=>{if(!d()){l(null),p(!0);try{const v=await f().removeProfile({profileId:t.id,deleteConfigDir:i()},R(r));ee(v.profiles),it(v.profiles),Tt(v.removedId),await at(r),n.screen.current()?.composer.model()?.providerID===v.removedId&&v.profiles.length>0&&await Ct(v.profiles[0].id,r),n.toast.show({title:`Removed ${t.name}`,description:v.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),s.close()}catch(v){l(N(v))}finally{p(!1)}}};return e.createComponent(n.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var v=ct();return e.insert(v,e.createComponent(n.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return s.close},children:"Cancel"}),null),e.insert(v,e.createComponent(n.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{M()},children:"Remove profile"}),null),v})()},get children(){var v=nr(),b=v.firstChild,S=b.nextSibling;return e.insert(b,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(S,e.createComponent(n.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return i()},onChange:o,get disabled(){return d()}})),e.insert(v,e.createComponent(a.Show,{get when(){return i()},get children(){var y=tr(),h=y.firstChild,c=h.nextSibling,g=c.firstChild,C=g.nextSibling;return e.insert(h,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(C,()=>t.configDir),y}}),null),e.insert(v,e.createComponent(a.Show,{get when(){return m()},children:y=>(()=>{var h=sn(),c=h.firstChild,g=c.nextSibling;return e.insert(c,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(g,y),h})()}),null),v}})})}function xt(t){const s=ie()?.directory;be(s),x(i=>{const o=t?.trim()??"",[d,p]=a.createSignal(o),[m,l]=a.createSignal(o?mn(o):""),[M,v]=a.createSignal(!1),[b,S]=a.createSignal(""),[y,h]=a.createSignal(!0),[c,g]=a.createSignal(!0),[C,j]=a.createSignal(!1),[_,B]=a.createSignal(null),[T,ce]=a.createSignal(null),[E,K]=a.createSignal(!1),Ie=a.createMemo(()=>{const P=new Set,$=new Set((z()??[]).map(I=>I.id)),D=s?{directory:s}:n.sessions.current()?.location;for(const I of yt()){const U=I.data.location.provider.list(D)??[];for(const V of U)$.has(V.id)||P.add(V.id)}return P}),ae=a.createMemo(()=>{const P=m().trim(),$=d().trim().length>0;return!P&&!$&&!M()?null:gn(P,z()??[],Ie())}),de=a.createMemo(()=>{const P=b().trim();return P||fn(m(),z()??[],n.desktop?.os)}),ye=()=>!C()&&d().trim().length>0&&gn(m(),z()??[],Ie())===null;a.createEffect(()=>{if(!E())return;const P=T();if(!P)return;const $=Y(P.id)[0]();$&&!$.active&&$.phase==="authenticated"&&(K(!1),i.close())});const ue=P=>{p(P),B(null),M()||l(mn(P))},we=P=>{v(!0),l(P.toLowerCase()),B(null)},De=async()=>{if(n.desktop)try{const $=(await n.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];$&&(S($),B(null))}catch(P){B(N(P))}},oe=async()=>{if(!ye())return;const P=d().trim(),$=m().trim(),D=b().trim();B(null),j(!0);try{const I=await f().addProfile({name:P,id:$,...D?{configDir:D}:{}},R(s));ee(I.profiles),it(I.profiles),je(I.profile.id,I.auth),await at(s),c()&&await Ct(I.profile.id,s),n.toast.show({title:`Added ${I.profile.name}`,description:I.profile.configDir,variant:"success"}),y()&&I.auth.status!=="authenticated"?(ce(I.profile),K(!0),Te(I.profile.id,s)):i.close()}catch(I){B(N(I))}finally{j(!1)}};return e.createComponent(n.ui.Dialog,{get title(){return e.memo(()=>!!T())()?`Sign in to ${T().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!T())()?`Profile "${T().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(a.Show,{get when(){return!T()},get fallback(){return(()=>{var P=ct();return e.insert(P,e.createComponent(n.ui.Button,{variant:"neutral",get onClick(){return i.close},get children(){return(()=>{const $=T()?.id;return $&&Y($)[0]()?.active?"Skip for now":"Done"})()}})),P})()},get children(){var P=ct();return e.insert(P,e.createComponent(n.ui.Button,{variant:"neutral",get disabled(){return C()},get onClick(){return i.close},children:"Cancel"}),null),e.insert(P,e.createComponent(n.ui.Button,{variant:"contrast",icon:"plus",get busy(){return C()},get disabled(){return!ye()},onClick:()=>{oe()},children:"Add profile"}),null),P}})},get children(){var P=ln();return e.insert(P,e.createComponent(a.Show,{get when(){return T()},get fallback(){return[(()=>{var $=rr();return $.firstChild,e.insert($,e.createComponent(n.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:ue,onSubmit:()=>{oe()},get disabled(){return C()},autofocus:!0}),null),$})(),(()=>{var $=ir();return $.firstChild,e.insert($,e.createComponent(n.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return m()},onInput:we,onSubmit:()=>{oe()},get disabled(){return C()},get invalid(){return!!ae()}}),null),e.insert($,e.createComponent(a.Show,{get when(){return ae()},get fallback(){return or()},children:D=>(()=>{var I=sr();return e.insert(I,D),I})()}),null),$})(),(()=>{var $=ar(),D=$.firstChild,I=D.nextSibling,U=I.firstChild,V=I.nextSibling,kt=V.firstChild,_t=kt.nextSibling;return e.insert(U,e.createComponent(n.ui.TextInput,{label:"Config Folder",get placeholder(){return fn(m(),z()??[],n.desktop?.os)},get value(){return b()},onInput:Pt=>{S(Pt),B(null)},get disabled(){return C()}})),e.insert(I,e.createComponent(a.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return C()},onClick:()=>{De()},children:"Browse"})}}),null),e.insert(_t,de),$})(),(()=>{var $=zt();return e.insert($,e.createComponent(n.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return y()},onChange:h,get disabled(){return C()}}),null),e.insert($,e.createComponent(n.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:g,get disabled(){return C()}}),null),$})(),e.createComponent(a.Show,{get when(){return _()},children:$=>(()=>{var D=sn(),I=D.firstChild,U=I.nextSibling;return e.insert(I,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(U,$),D})()})]},children:$=>[(()=>{var D=lr(),I=D.firstChild,U=I.firstChild,V=U.nextSibling;return e.insert(U,()=>$().name),e.insert(V,()=>$().id),D})(),(()=>{var D=cr();return e.insert(D,()=>$().configDir),D})(),e.createComponent(St,{get profileId(){return $().id},directory:s,showWhenHealthy:!0})]})),P}})})}function Wt(){const r=ie()?.directory;x(s=>{const[i,o]=a.createSignal(!1),[d,p]=a.createSignal(null),m=async b=>{o(!0);try{await be(r,!0),await _e(void 0,r,b)}finally{o(!1)}};queueMicrotask(()=>{m(!1)});const l=()=>n.screen.current()?.composer.model()?.providerID,M=async b=>{if(!d()){p(b);try{await Ct(b,r)||n.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},v=async b=>{if(n.desktop)try{await n.desktop.reveal(b)||n.toast.show({title:"Profile folder does not exist on disk yet",description:b,variant:"default"})}catch(S){n.toast.show({title:"Could not reveal folder",description:N(S),variant:"error"})}};return e.createComponent(n.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var b=ct();return e.insert(b,e.createComponent(n.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return i()},onClick:()=>{m(!0)},children:"Refresh"}),null),e.insert(b,e.createComponent(n.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{s.close(),xt()},children:"Add profile"}),null),e.insert(b,e.createComponent(n.ui.Button,{variant:"contrast",get onClick(){return s.close},children:"Done"}),null),b})()},get children(){var b=ln();return e.insert(b,e.createComponent(a.Show,{get when(){return z()!==void 0},get fallback(){return(()=>{var S=ur(),y=S.firstChild;return e.insert(S,e.createComponent(n.ui.Loader,{size:"small"}),y),S})()},get children(){return e.createComponent(a.Show,{get when(){return(z()??[]).length>0},get fallback(){return pr()},get children(){var S=dr();return e.insert(S,e.createComponent(a.For,{get each(){return(z()??[]).map(y=>y.id)},children:y=>{const h=()=>wt(y),c=()=>Ee(y)[0]()??h()?.auth,g=()=>Y(y)[0](),C=()=>Tr(c()?.status),j=()=>Or(h()?.source),_=()=>l()===y,B=()=>h()?.source==="config",T=()=>B()||h()?.removable===!1,ce=()=>{const E=g();return E?E.active||E.phase==="tty_required"||E.phase==="error"||E.phase==="timeout":!1};return e.createComponent(a.Show,{get when(){return h()},children:E=>(()=>{var K=mr(),Ie=K.firstChild,ae=Ie.firstChild,de=ae.firstChild,ye=de.firstChild,ue=ye.nextSibling,we=ue.nextSibling,De=we.nextSibling,oe=de.nextSibling,P=oe.firstChild,$=ae.nextSibling;return e.insert(ye,()=>E().name),e.insert(ue,()=>E().id),e.insert(we,()=>C().label),e.insert(de,e.createComponent(a.Show,{get when(){return j()},children:D=>(()=>{var I=dn();return e.insert(I,D),I})()}),De),e.insert(De,()=>hn(E().autoCompactWindow)),e.insert(ae,e.createComponent(a.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var D=cn();return e.insert(D,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),D}}),oe),e.insert(P,()=>E().configDir),e.insert(oe,e.createComponent(a.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(n.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${E().name}`},size:"small",variant:"ghost-muted",onClick:()=>{v(E().configDir)}})}})}}),null),e.insert($,e.createComponent(n.ui.Button,{size:"small",get variant(){return _()?"neutral":"contrast"},get icon(){return _()?"check-small":void 0},get busy(){return d()===E().id},get disabled(){return _()||!n.screen.current()},onClick:()=>{M(E().id)},get children(){return _()?"In use":"Use"}}),null),e.insert($,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!g()?.active},onClick:()=>{Te(E().id,r)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert($,e.createComponent(n.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return T()},onClick:()=>xn(E(),r),children:"Remove"}),null),e.insert(K,e.createComponent(a.Show,{get when(){return T()},get children(){var D=cn();return e.insert(D,()=>B()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),D}}),null),e.insert(K,e.createComponent(a.Show,{get when(){return ce()},get children(){return e.createComponent(St,{get profileId(){return E().id},directory:r})}}),null),e.effect(D=>{var I=_()?"true":"false",U=C().tone,V=E().configDir;return I!==D.e&&e.setAttribute(K,"data-active",D.e=I),U!==D.t&&e.setAttribute(we,"data-tone",D.t=U),V!==D.a&&e.setAttribute(P,"title",D.a=V),D},{e:void 0,t:void 0,a:void 0}),K})()})}})),S}})}}),null),e.insert(b,e.createComponent(Sn,{directory:r}),null),b}})})}function kn(t){const r=a.createUniqueId(),[s,i]=a.createSignal(null),[o,d]=a.createSignal(null),[p,m]=a.createSignal(!1),[l,M]=a.createSignal(null),[v,b]=a.createSignal(Date.now());let S=a.untrack(()=>{const u=t.screen.composer.model()?.providerID;return ot(u)?u:""});const y=()=>{const u=t.screen.composer.model()?.providerID;return ot(u)?(S=u,u):S},h=()=>t.session.id,c=()=>t.session.directory,g=()=>{const u=y();return u?rt(h(),u)[0]():[]},[C,j]=a.createSignal(Date.now());a.createEffect(()=>{const u=y();u&&a.untrack(()=>Rt(h(),u,c(),!0))}),a.createEffect(()=>{if(g().length===0)return;const u=setInterval(()=>j(Date.now()),1e3);a.onCleanup(()=>clearInterval(u))});const _=()=>{const u=y();return u?ft(h(),u)[0]():void 0},B=()=>{const u=y();return u?vt(u)[0]():void 0},T=()=>{const u=y();return u?Bt(u)[0]():!1},ce=()=>{const u=y();return u?Ee(u)[0]():void 0},E=()=>{const u=y();return u?Y(u)[0]():void 0};a.createEffect(()=>{const u=h(),L=y(),F=c();L&&a.untrack(()=>{be(F),st(u,L,F,!0),_e(L,F,!1),Be(L,F,!1).then(()=>{n.signal.aborted||b(Date.now())})})});const K=()=>_()?.mode??Oe()?.mode??"auto",Ie=()=>dt.find(u=>u.id===K())??dt[1],ae=()=>{const u=y();return u?wt(u):void 0},de=()=>{const u=y();return u?J(u,_()):"Claude"},ye=()=>hn(_()?.autoCompactWindow??ae()?.autoCompactWindow),ue=()=>{const u=ce()?.status;return u==="unauthenticated"||u==="expired"},we=()=>{const u=_();return u?.busy?"busy":E()?.active||ue()?"warning":u?.lastError?"error":u?.connected?"connected":"idle"},De=()=>{const u=_();return u?.busy?"Running":E()?.active?"Signing in":ue()?"Sign in required":u?.lastError?"Error":u?.connected?"Connected":"Standby"},oe=()=>{const u=ae()?.configDir,L=ce()?.accountEmail;return`${de()} — ${De()}${L?` · ${L}`:""}${u?` (${u})`:""}`},P=()=>l()??_()?.lastError??null,$=()=>ue()||E()?.active?null:Rr(B()?.credentialExpiresAt??ce()?.credentialExpiresAt,v()),D=async u=>{const L=y();if(!L||s()!==null||K()===u)return;const F=h(),te=c();M(null),i(u);const Ce=G(F,L),X=Le(Ce);try{const ne=await f().setMode({sessionID:F,profileId:L,mode:u},R(te));Re(F,L,ne,X),Oe()?.remember&&$t(te)}catch(ne){M(N(ne))}finally{i(null)}},I=()=>_()?.chrome??!1,U=()=>_()?.codeModeEnabled??Oe()?.codeMode??!0,V=()=>_()?.relayedToolCount??0,kt=async u=>{const L=y();if(!L||o()!==null||U()===u)return;const F=h(),te=c();M(null),d(u);const Ce=G(F,L),X=Le(Ce);try{const ne=await f().setCodeMode({sessionID:F,profileId:L,enabled:u},R(te));Re(F,L,ne,X),Oe()?.remember&&$t(te)}catch(ne){M(N(ne))}finally{d(null)}},_t=async()=>{const u=y();if(!u||p())return;const L=h(),F=c();M(null),m(!0);const te=G(L,u),Ce=Le(te);try{const X=await f().resetSession({sessionID:L,profileId:u},R(F));Re(L,u,X,Ce),n.toast.show({title:`${J(u,X)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(X){M(N(X))}finally{m(!1)}},Pt=()=>{const u=y();!u||T()||Be(u,c(),!0).then(()=>{n.signal.aborted||b(Date.now())})},Qt=`${r}-mode`,Kt=`${r}-mode-hint`,Pn=`${r}-codemode-hint`;return(()=>{var u=hr(),L=u.firstChild,F=L.firstChild,te=F.firstChild,Ce=te.nextSibling,X=F.nextSibling,ne=X.firstChild,Fe=L.nextSibling,Vt=Fe.firstChild,In=Vt.firstChild,It=Vt.nextSibling,Gt=It.nextSibling,Dt=Fe.nextSibling,Yt=Dt.firstChild,Dn=Yt.nextSibling,Mt=Dt.nextSibling,Jt=Mt.firstChild,Mn=Jt.firstChild,lt=Mn.nextSibling,An=lt.firstChild,qn=Jt.nextSibling,Xt=Mt.nextSibling,At=Xt.firstChild;return e.insert(Ce,de),e.insert(X,e.createComponent(a.Show,{get when(){return ce()?.subscriptionType},children:k=>(()=>{var A=dn();return e.insert(A,k),A})()}),ne),e.insert(ne,ye),e.insert(u,e.createComponent(a.Show,{get when(){return y()},children:k=>e.createComponent(St,{get profileId(){return k()},get directory(){return c()}})}),Fe),e.insert(u,e.createComponent(a.Show,{get when(){return P()},children:k=>(()=>{var A=vr(),O=A.firstChild,q=O.nextSibling;return e.insert(O,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(q,k),e.effect(()=>e.setAttribute(A,"title",k())),A})()}),Fe),e.insert(u,e.createComponent(a.Show,{get when(){return $()},children:k=>(()=>{var A=br(),O=A.firstChild,q=O.nextSibling;return e.insert(O,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(q,k),e.effect(()=>e.setAttribute(A,"title",k())),A})()}),Fe),e.setAttribute(In,"id",Qt),e.setAttribute(It,"aria-labelledby",Qt),e.insert(It,e.createComponent(a.For,{each:dt,children:k=>{const A=()=>K()===k.id,O=()=>s()===k.id;return(()=>{var q=on(),pe=q.firstChild;return q.$$click=()=>{D(k.id)},e.setAttribute(q,"aria-describedby",Kt),e.insert(pe,()=>k.label),e.insert(q,e.createComponent(a.Show,{get when(){return!O()},get fallback(){return e.createComponent(n.ui.Loader,{size:"small"})},get children(){return e.createComponent(a.Show,{get when(){return A()},get children(){var Q=an();return e.insert(Q,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),Q}})}}),null),e.effect(Q=>{var Z=A(),me=s()!==null;return Z!==Q.e&&e.setAttribute(q,"aria-pressed",Q.e=Z),me!==Q.t&&(q.disabled=Q.t=me),Q},{e:void 0,t:void 0}),q})()}})),e.setAttribute(Gt,"id",Kt),e.insert(Gt,()=>Ie().detail),e.insert(Yt,e.createComponent(n.ui.Switch,{get label(){return e.memo(()=>!!(V()>0&&U()))()?`OpenCode tools (${V()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return U()},onChange:k=>{kt(k)},get disabled(){return o()!==null}})),e.setAttribute(Dn,"id",Pn),e.insert(Dt,e.createComponent(a.Show,{get when(){return I()},get children(){var k=gr(),A=k.firstChild;return e.insert(k,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"}),A),k}}),null),e.insert(u,e.createComponent(a.Show,{get when(){return g().length>0},get children(){var k=fr(),A=k.firstChild,O=A.nextSibling;return e.insert(O,e.createComponent(a.For,{get each(){return g()},children:q=>(()=>{var pe=yr(),Q=pe.firstChild,Z=Q.firstChild,me=Z.nextSibling;return e.insert(Q,e.createComponent(n.ui.Loader,{size:"small"}),Z),e.insert(Z,(()=>{var se=e.memo(()=>q.kind==="task");return()=>se()?q.description??"Background task":q.label})()),e.insert(me,()=>Dr(C()-q.startedAt),null),e.insert(me,(()=>{var se=e.memo(()=>q.tools>0);return()=>se()?` · ${q.tools} ${q.tools===1?"tool":"tools"}`:""})(),null),e.insert(pe,e.createComponent(a.Show,{get when(){return q.lastAction},children:se=>(()=>{var Ne=wr();return e.insert(Ne,se),e.effect(()=>e.setAttribute(Ne,"title",se())),Ne})()}),null),e.effect(()=>e.setAttribute(Z,"title",q.description??q.label)),pe})()})),k}}),Mt),lt.$$click=Pt,e.insert(lt,e.createComponent(a.Show,{get when(){return T()},get fallback(){return e.createComponent(n.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(n.ui.Loader,{size:"small"})}}),An),e.insert(qn,e.createComponent(a.Show,{get when(){return B()},get fallback(){return(()=>{var k=un();return e.insert(k,()=>T()?"Loading quota...":"Click Refresh to load quota."),k})()},children:k=>e.createComponent(a.Show,{get when(){return e.memo(()=>!k().error)()&&k().buckets.length>0},get fallback(){return(()=>{var A=un();return e.insert(A,()=>k().error??"No quota data available."),A})()},get children(){return[e.createComponent(a.For,{get each(){return k().buckets},children:A=>{const O=Math.max(0,Math.min(100,Math.round(A.usedPercent))),q=jr(O),pe=ut(A.resetLabel);return(()=>{var Q=Sr(),Z=Q.firstChild,me=Z.firstChild,se=me.firstChild,Ne=Z.nextSibling,Zt=Ne.firstChild;return e.insert(me,()=>A.label,se),e.insert(se,`${O}% used`),e.insert(Z,e.createComponent(a.Show,{when:pe,get children(){var en=$r();return e.insert(en,pe),en}}),null),e.setAttribute(Zt,"data-tone",q),e.setStyleProperty(Zt,"width",`${O}%`),Q})()}}),e.createComponent(a.Show,{get when(){return k().activity.length>0},get children(){var A=Cr();return e.insert(A,e.createComponent(a.For,{get each(){return k().activity},children:O=>(()=>{var q=xr();return e.insert(q,()=>yn(O)),q})()})),A}})]}})})),e.insert(Xt,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{_t()},children:"Reset session"}),At),e.insert(At,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),xt()},children:"Add profile"}),null),e.insert(At,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),Wt()},children:"Manage"}),null),e.effect(k=>{var A=oe(),O=we(),q=T();return A!==k.e&&e.setAttribute(L,"title",k.e=A),O!==k.t&&e.setAttribute(te,"data-state",k.t=O),q!==k.a&&(lt.disabled=k.a=q),k},{e:void 0,t:void 0,a:void 0}),u})()}const _n=t=>{const[r]=a.untrack(()=>ht(t)),[s]=a.untrack(()=>vt(t)),i=r(),o=s(),d=!!(i&&i.windows.length>0);if(o&&!o.error&&o.buckets.length>0&&(!d||o.fetchedAt>=i.at))return{percent:Math.max(...o.buckets.map(p=>p.usedPercent)),lines:o.buckets.map(p=>{const m=ut(p.resetLabel);return`${p.label}: ${Math.round(p.usedPercent)}% used${m?`, ${m}`:""}`})};if(i&&i.windows.length>0)return{percent:Math.max(...i.windows.map(p=>p.usedPercent)),lines:i.windows.map(p=>{const m=Er[p.name]??p.name.replace(/_/g," "),l=p.resetLabel?ut(p.resetLabel):"";return`${m}: ${p.usedPercent}% used${l?`, ${l}`:""}`})}};n.add($e.ComposerPill,{id:"controls",order:1e3,show(t){const r=t.screen.composer.model()?.providerID;if(!ot(r))return;const s=t.session.id,i=t.session.directory,[o]=a.untrack(()=>ft(s,r)),[d]=a.untrack(()=>Ee(r)),[p]=a.untrack(()=>Y(r));wn(s,r,i);const m=o(),l=d(),M=p(),v=m?.mode??Oe()?.mode??"auto",b=J(r,m),S=l?.status==="unauthenticated"||l?.status==="expired",[y]=a.untrack(()=>rt(s,r));a.untrack(()=>Rt(s,r,i));const h=y().length,c=h>0?`${h} ${h===1?"agent":"agents"} · ${pn[v]}`:pn[v];let g,C="Standby";m?.busy?(g="success",C="Running"):M?.active?(g="warning",C="Signing in..."):S?(g="warning",C="Sign in required"):m?.lastError?(g="danger",C="Error"):m?.connected&&(g="success",C="Connected");const j=`${b} — ${C}`,_=_n(r);if(!_)return{icon:"brain",label:c,title:j,tone:g};const B=Math.min(100,Math.max(0,Math.round(_.percent/Ge)*Ge)),T=_.percent>=90?"danger":_.percent>=75?"warning":void 0;return{icon:n.icons[`quota${B}`]??"brain",label:_.percent>=75?`${Math.round(_.percent)}% · ${c}`:c,title:`${j}
${_.lines.join(`
`)}`,tone:T??g}},menu:t=>kn(t)});const Ht=async t=>{const r=n.screen.current()?.composer.model()?.providerID;if(ot(r))return r;const s=await be(t)??z()??[];if(s.length!==0)return s.length===1?s[0].id:a.runWithOwner(w,()=>n.dialogs.select({title:"Claude Multiuser: Select Profile",options:s.map(i=>({title:i.name,description:i.configDir,value:i.id}))}))};return n.add($e.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const r=typeof t=="string"?t.trim():"";xt(r||void 0)}})),n.add($e.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{Wt()}})),n.add($e.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=ie();if(!t){n.toast.show({title:"No active session to reset",variant:"default"});return}const r=await Ht(t.directory);if(!r)return;const s=G(t.sessionID,r),i=Le(s);try{const o=await f().resetSession({sessionID:t.sessionID,profileId:r},R(t.directory));Re(t.sessionID,r,o,i),n.toast.show({title:`${J(r,o)} session reset`,variant:"success"})}catch(o){n.toast.show({title:"Failed to reset Claude session",description:N(o),variant:"error"})}}})),n.add($e.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=ie(),r=await Ht(t?.directory);if(!r){n.toast.show({title:"No Claude profile selected",variant:"default"});return}const s=J(r,void 0),i=n.toast.show({title:`Fetching ${s} quota...`,variant:"loading",persistent:!0});try{const o=await Be(r,t?.directory,!0);if(!o||n.signal.aborted)return;n.toast.show({title:o.error?`${s} quota error`:`${s} Quota & Resets`,description:Br(o),variant:o.error?"error":"default",duration:1e4})}catch(o){n.toast.show({title:`${s} quota error`,description:N(o),variant:"error"})}finally{i.dismiss()}}})),()=>{for(const t of Nt)try{t()}catch{}for(const t of le.values())try{t.dismiss()}catch{}le.clear(),ve.clear(),Se.clear(),xe.clear(),Ae.clear(),qe.clear(),Ye.clear(),Je.clear(),Xe.clear(),fe.clear(),pt.clear(),re.clear(),et.clear(),gt.clear(),ze.clear(),ke.clear(),he.clear(),tt.clear()}}});e.delegateEvents(["click"]);exports.default=Ur;
