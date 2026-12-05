"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),he=require("@opencode/plugin/gui"),wr=require("@opencode/plugin/rpc"),U={anyOf:[{type:"string"},{type:"null"}]},ir={anyOf:[{type:"number"},{type:"null"}]},Wt={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:ir,resetLabel:U},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},ar={type:"string",enum:["auto","accept-edits","default","plan"]},Cr={type:"string",enum:["default","discovered","config","custom"]},$r={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},We={type:"object",properties:{status:$r,accountEmail:U,subscriptionType:U,credentialExpiresAt:U,checkedAt:ir,message:U},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Te={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Cr,removable:{type:"boolean"},auth:We},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Sr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},xr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},kr={type:"object",properties:{profileId:{type:"string"},status:xr,auth:We,authUrl:U,commandHint:U,message:U},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Ht={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Qt={type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},required:["codeMode","mode","remember"],additionalProperties:!1},Oe={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:ar,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:U,autoCompactWindow:{type:"number"},lastError:U},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},_r={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},Pr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Ir={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:_r},activity:{type:"array",items:Pr},credentialExpiresAt:U,error:U},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Dr=wr.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Te}},required:["profiles"],additionalProperties:!1}},getState:{input:Ht,output:Oe},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:ar},required:["sessionID","profileId","mode"],additionalProperties:!1},output:Oe},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Oe},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Oe},resetSession:{input:Ht,output:Oe},getChatDefaults:{input:{type:"object",properties:{},additionalProperties:!1},output:Qt},setChatDefaults:{input:{type:"object",properties:{codeMode:{type:"boolean"},mode:{type:"string",enum:["auto","accept-edits","default","plan"]},remember:{type:"boolean"}},additionalProperties:!1},output:Qt},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Ir},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[Wt,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Te,profiles:{type:"array",items:Te},auth:We},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Te}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:kr},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Te},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Sr,authUrl:U,commandHint:U,message:U},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:Wt},required:["profileId"],additionalProperties:!1}}}});var Mr=e.template('<div class="clm-sec clm-settings"><div class=clm-sec-head><span class=clm-sec-title>Settings: defaults for new chats'),Ar=e.template("<div class=clm-loading-row><span>Loading settings..."),kt=e.template("<div class=clm-switch-group>"),qr=e.template("<p class=clm-hint>Claude also gets OpenCode's own tools, through a private connection inside the plugin: real OpenCode subagents on any model, OpenCode's question form, Code Mode's execute, and your MCP servers. Tools Claude Code already has (files, shell, web) aren't passed. The tool list adds a little context once per chat (then it's read from cache). Switching it in the middle of a chat costs a small cache rebuild, so pick it at the start."),zr=e.template("<div class=clm-sec-head><span class=clm-sec-title>Approval mode"),Lr=e.template("<div role=group class=clm-mode-grid>"),Er=e.template("<p class=clm-hint>Ask and Accept edits stop at OpenCode's permission prompt, so unattended runs (subagents, automations) on these profiles wait until someone answers. OpenCode's plan agent always uses Plan."),jr=e.template("<p class=clm-hint>These apply to new chats only; a chat keeps the settings it started with. Claude in Chrome is offered on request: Claude asks before connecting your browser."),Vt=e.template("<span class=clm-check-icon aria-hidden=true>"),Gt=e.template("<button type=button class=clm-seg-btn><span>"),_t=e.template("<p class=clm-auth-sub>"),Fe=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Rr=e.template("<div class=clm-code-row>"),Ne=e.template("<div class=clm-auth-actions>"),Br=e.template("<div class=clm-auth-box>"),Tr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),Or=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),Fr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),ot=e.template("<div class=clm-dlg-footer>"),Kt=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Yt=e.template("<div class=clm-dlg>"),Nr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Ur=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Wr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Hr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),Qr=e.template("<p class=clm-field-error>"),Vr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Gr=e.template('<p class="clm-field-hint clm-mono">'),Kr=e.template("<div class=clm-profile-list>"),Yr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),Jr=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),Jt=e.template("<p class=clm-field-hint>"),Xr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),Xt=e.template("<span class=clm-chip>"),Zr=e.template('<p class="clm-hint clm-chrome-note"> Claude in Chrome: in use in this chat'),en=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-switch-group></div><p class=clm-hint>Switching mid-chat costs a small cache rebuild. More in Manage &gt; Settings.</p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),tn=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),rn=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Zt=e.template("<p class=clm-hint>"),nn=e.template("<div class=clm-usage-footer>"),an=e.template("<span class=clm-usage-reset>"),on=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),sn=e.template("<span>");const Ue=1e4,ln=4e5,cn=10080*60*1e3,dn=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,un=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),pn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},st=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}];function N(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const C=r.message;if(typeof C=="string"&&C.trim().length>0)return C}try{const C=JSON.stringify(r);return C===void 0?String(r):C}catch{return String(r)}}function mn(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function gn(r){const C=/^claude(\d+)$/.exec(r);return C?`Claude ${C[1]}`:r==="claude"?"Claude":r}function er(r){const k=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(k.length===0)return"";let g;return k[0]==="claude"?k.length===1?g="claude":k.length===2&&/^\d+$/.test(k[1])?g=`claude${k[1]}`:g=k.join("-"):k[0].startsWith("claude")?g=k.join("-"):g=`claude-${k.join("-")}`,g.slice(0,48).replace(/-+$/,"")}function tr(r,C,k){const g=r.trim();return g?g==="claude"||g==="claude-agent"?`ID "${g}" is reserved so the built-in Claude Agent remains untouched.`:C.some(D=>D.id===g)?`A Claude profile with ID "${g}" already exists.`:un.has(g)||k.has(g)?`ID "${g}" conflicts with a built-in OpenCode provider.`:g.length<2||g.length>48?"Profile ID must be between 2 and 48 characters.":dn.test(g)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function rr(r,C,k){const g=r.trim()||"claude-custom",D=g.startsWith("claude")?`.${g}`:`.claude-${g}`;for(const X of C){const W=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(W&&W[1])return`${W[1]}${W[2]}${D}`}return k==="windows"?`~\\${D}`:`~/${D}`}function nr(r){const C=typeof r=="number"&&Number.isFinite(r)&&r>0?r:ln;return C>=1e3?`${Math.round(C/1e3)}k`:String(C)}function fn(r){const C=r.trim().replace(/^resets\s+/i,"");if(!C)return"";let k="";try{k=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(k){const g=` (${k})`;if(C.toLowerCase().endsWith(g.toLowerCase()))return C.slice(0,-g.length).trim()}return C}function lt(r){const C=fn(r);return C?`resets ${C}`:""}const He=5;function hn(r){const C='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(r<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${C}</svg>`;if(r>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${C}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const k=2.375,g=2*Math.PI*k,D=(r/100*g).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${C}<circle cx="8" cy="8" r="${k}" fill="none" stroke="currentColor" stroke-width="${2*k}" stroke-dasharray="${D} ${g.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const vn=Object.fromEntries(Array.from({length:100/He+1},(r,C)=>[`quota${C*He}`,hn(C*He)])),bn={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function yn(r){return r>=90?"low":r>=75?"warn":"ok"}function or(r){const C=r.requests.toLocaleString("en-US"),k=r.sessions.toLocaleString("en-US"),g=r.sessions===1?"session":"sessions";return`${r.window}: ${C} req · ${k} ${g}`}function wn(r,C){if(!r)return null;const k=Date.parse(r);if(!Number.isFinite(k))return null;const g=k-C;if(g>cn)return null;if(g<=0)return"Claude credentials expired. Sign in again to continue.";const D=Math.max(1,Math.ceil(g/6e4)),X=Math.floor(D/1440),W=Math.ceil(D/60),se=X>=1?`${X} ${X===1?"day":"days"}`:W>=1?`${W} ${W===1?"hour":"hours"}`:`${D}m`,ke=new Date(k).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${se} (${ke}).`}function Cn(r){if(r.error)return r.error;const C=r.buckets.map(k=>{const g=Math.max(0,Math.min(100,Math.round(k.remainingPercent))),D=lt(k.resetLabel);return`${k.label}: ${g}% left${D?` · ${D}`:""}`});return r.activity.length>0&&C.push(r.activity.map(or).join(" · ")),C.length>0?C.join(`
`):"No quota data available."}function $n(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function Sn(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function xn(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function Pt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const kn=`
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
`,_n=he.Plugin.define({icons:vn,setup(r){r.add(he.Style,kn);const C=s.getOwner(),k=(t,n)=>s.runWithOwner(C,()=>r.dialogs.open(t,n)),g=()=>r.client.rpc(Dr),[D,X]=s.createSignal(void 0);let W=null,se=0,ke=0;const ve=new Map,be=new Set,_e=new Set,Pe=new Map,Qe=new Map,Ve=new Map,Ge=new Map,le=new Map,ct=new Map,dt=new Map,Ke=new Set,te=new Map,Ye=new Map,ut=new Map,Ie=new Set,ye=new Set,ce=new Map,Je=new Map,de=new Map,ie=new Map,ae=(t,n)=>`${t}\0${n}`,De=t=>{const n=(Qe.get(t)??0)+1;return Qe.set(t,n),n},pt=(t,n)=>{const o=ae(t,n);let i=ve.get(o);return i||(i=s.createSignal(void 0),ve.set(o,i)),i},mt=t=>{let n=dt.get(t);return n||(n=s.createSignal(void 0),dt.set(t,n)),n},gt=t=>{let n=le.get(t);return n||(n=s.createSignal(void 0),le.set(t,n)),n},It=t=>{let n=ct.get(t);return n||(n=s.createSignal(!1),ct.set(t,n)),n},Me=t=>{let n=Ye.get(t);return n||(n=s.createSignal(void 0),Ye.set(t,n)),n},ft=t=>{let n=ut.get(t);return n||(n=s.createSignal(!1),ut.set(t,n)),n},Q=t=>{let n=Je.get(t);return n||(n=s.createSignal(void 0),Je.set(t,n)),n},Ae=(t,n)=>{const[,o]=Me(t);Ie.add(t),ce.delete(t),o(n)},Xe=t=>{for(const n of t)n.auth&&Ae(n.id,n.auth)},Dt=t=>{Ie.delete(t),ce.delete(t),Ye.get(t)?.[1](void 0),Je.get(t)?.[1](void 0),le.get(t)?.[1](void 0),dt.get(t)?.[1](void 0),Ke.delete(t),ie.get(t)?.dismiss(),ie.delete(t);const n=`\0${t}`;for(const o of be)o.endsWith(n)&&be.delete(o);for(const o of ve.keys())o.endsWith(n)&&ve.get(o)?.[1](void 0)},R=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),re=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},ht=()=>{const t=new Set,n=[],o=r.sessions.current()?.server;o&&(t.add(o.id),n.push(o));for(const i of r.servers.list()){if(t.has(i))continue;const a=r.servers.get(i);a?.builtin&&(t.add(i),n.push(a))}if(n.length===0)for(const i of r.servers.list()){const a=r.servers.get(i);if(a){n.push(a);break}}return n},Ze=async t=>{const n=ht(),o=r.sessions.current()?.location,i=[];t&&i.push({directory:t}),o&&o.directory!==t&&i.push(o),i.length===0&&i.push(void 0),await Promise.all(n.flatMap(a=>i.map(async d=>{try{a.data.location.provider.invalidate(d),a.data.location.model.invalidate(d),await Promise.all([a.data.location.provider.sync(d),a.data.location.model.sync(d)])}catch{}})))},ue=(t,n=!1)=>{const o=s.untrack(D);if(!n&&o!==void 0)return Promise.resolve(o);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&W)return W;if(!n&&se>0&&Date.now()-se<Ue)return Promise.resolve(void 0);const i=++ke,a=g().listProfiles({},R(t)).then(d=>r.signal.aborted||i!==ke?s.untrack(D):(se=0,X(d.profiles),Xe(d.profiles),d.profiles)).catch(()=>{i===ke&&(se=Date.now())}).finally(()=>{W===a&&(W=null)});return W=a,a},et=t=>{if(!t)return!1;const n=D();return n===void 0?mn(t):n.some(o=>o.id===t)},vt=t=>D()?.find(n=>n.id===t),V=(t,n)=>{if(n?.profileName)return n.profileName;const o=vt(t);return o?.name?o.name:gn(t)},qe=(t,n,o,i)=>{const a=ae(t,n);if(i!==void 0){const u=Ve.get(a)??0;if(i<u)return;Ve.set(a,i)}else Ve.set(a,Qe.get(a)??0);const[,d]=pt(t,n);be.add(a),Pe.delete(a),d(o)},tt=(t,n,o,i=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const a=ae(t,n);if(!i){if(be.has(a)||_e.has(a))return Promise.resolve();const m=Pe.get(a);if(m!==void 0&&Date.now()-m<Ue)return Promise.resolve()}const d=De(a);_e.add(a);const u=g().getState({sessionID:t,profileId:n},R(o)).then(m=>{r.signal.aborted||qe(t,n,m,d)}).catch(()=>{Pe.set(a,Date.now())}).finally(()=>{_e.delete(a)});return Ge.set(a,u),u.finally(()=>{Ge.get(a)===u&&Ge.delete(a)}),u},we=(t,n,o=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const i=t??"*";if(!o){if(t&&Ie.has(t)||ye.has(i))return Promise.resolve(void 0);const a=ce.get(i);if(a!==void 0&&Date.now()-a<Ue)return Promise.resolve(void 0)}return ye.add(i),t&&ft(t)[1](!0),g().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},R(n)).then(a=>{if(!r.signal.aborted){ce.delete(i);for(const d of a.statuses)Ae(d.profileId,d.auth);return a}}).catch(()=>{ce.set(i,Date.now())}).finally(()=>{ye.delete(i),t&&ft(t)[1](!1)})},sr=(t,n,o)=>{if(!t||!n)return;const i=ae(t,n),a=!be.has(i)&&!_e.has(i)&&(()=>{const u=Pe.get(i);return u===void 0||Date.now()-u>=Ue})(),d=!Ie.has(n)&&!ye.has(n)&&!ye.has("*")&&(()=>{const u=ce.get(n);return u===void 0||Date.now()-u>=Ue})();Ke.has(n)||(Ke.add(n),queueMicrotask(()=>{g().getLiveQuota({profileId:n},R(o)).then(u=>{const[m,l]=mt(n);u.live&&u.live.windows.length>0&&(!m()||u.live.at>m().at)&&l(u.live)}).catch(()=>Ke.delete(n))})),!(!a&&!d)&&queueMicrotask(()=>{s.untrack(()=>{ue(o),a&&tt(t,n,o,!1),d&&we(n,o,!1)})})},ze=(t,n,o=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const i=te.get(t);if(i&&!o)return i;const[,a]=gt(t),[,d]=It(t);d(!0);const u=g().getUsage({profileId:t,force:o},R(n)).then(m=>{if(!r.signal.aborted)return te.get(t)===u&&a(m),m}).catch(m=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:N(m)};return te.get(t)===u&&a(l),l}).finally(()=>{te.get(t)===u&&(te.delete(t),d(!1))});return te.set(t,u),u},Mt=async(t,n)=>{const o=re(),i=n??o?.directory,a=[we(t,i,!0),ue(i,!0),ze(t,i,!0)],d=new Set;o&&(d.add(o.sessionID),a.push(tt(o.sessionID,t,i,!0)));const u=`\0${t}`;for(const m of ve.keys()){if(!m.endsWith(u))continue;const l=m.slice(0,-u.length);!l||d.has(l)||(d.add(l),a.push(tt(l,t,i,!0)))}await Promise.all(a)},bt=async(t,n)=>{const o=r.screen.current();if(!o)return!1;const i=()=>{const a=o.composer.model(),d=r.sessions.current()?.server??ht()[0],u=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(u)??[]).filter(h=>h.providerID===t),w=[];a?.modelID&&l.some(h=>(h.modelID??h.id)===a.modelID)&&w.push(a.modelID);for(const h of l){const $=h.modelID??h.id;$&&!w.includes($)&&w.push($)}for(const h of["claude-opus-5-5","claude-sonnet-5-5"])w.includes(h)||w.push(h);for(const h of w)if(o.composer.setModel({providerID:t,modelID:h}))return!0;return!1};return i()?!0:(await Ze(n),i())},At=async(t,n)=>{const[o,i]=Q(t),a=s.untrack(o);a&&i({...a,cancelling:!0});try{await g().cancelLogin({profileId:t},R(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:N(d),variant:"error"})}finally{const d=s.untrack(o);d&&d.cancelling&&i({...d,cancelling:!1})}},lr=async(t,n,o)=>{const i=n.trim();if(!i)return!1;const[a,d]=Q(t),u=s.untrack(a);u&&d({...u,submittingCode:!0});try{const m=await g().submitLoginCode({profileId:t,code:i},R(o));if(!m.submitted){const l=s.untrack(a);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return m.submitted}catch(m){const l=s.untrack(a);return l&&d({...l,submittingCode:!1,message:N(m)}),!1}finally{const m=s.untrack(a);m&&m.submittingCode&&d({...m,submittingCode:!1})}},cr=t=>{const[n,o]=Q(t),i=s.untrack(n);i&&!i.active&&o(void 0)},Le=(t,n,o)=>{if(r.signal.aborted)return Promise.resolve(void 0);const i=de.get(t);if(i)return i;const a=V(t,void 0),[,d]=Q(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),ie.get(t)?.dismiss();const u=r.toast.show({title:`Signing in to ${a}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{At(t,n)}}]});ie.set(t,u);const m=g().loginProfile({profileId:t},R(n)).then(async l=>{if(!r.signal.aborted){if(Ae(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Mt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${V(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${V(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${V(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${V(l.profileId,void 0)} sign-in timed out`:`${V(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const w=N(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:w,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${a} sign-in failed`,description:w,variant:"error"})}).finally(()=>{de.get(t)===m&&de.delete(t),ie.get(t)===u&&ie.delete(t),u.dismiss()});return de.set(t,m),m},qt=[],Ee=g().events;Ee?.on&&qt.push(Ee.on("profilesChanged",t=>{const n=t?.data;n&&(se=0,X(n.profiles),Xe(n.profiles),n.reason==="removed"&&Dt(n.profileId),Ze(re()?.directory))},{signal:r.signal}),Ee.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[o,i]=Q(n.profileId),a=s.untrack(o),d=xn(n.phase),u=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?a?.authUrl??null:null);i({profileId:n.profileId,active:d,phase:n.phase,authUrl:u,commandHint:n.commandHint??(n.phase==="tty_required"?a?.commandHint??null:null),message:n.message,submittingCode:d?a?.submittingCode??!1:!1,cancelling:d?a?.cancelling??!1:!1}),n.phase==="authenticated"&&!de.has(n.profileId)&&Mt(n.profileId,re()?.directory)},{signal:r.signal}),Ee.on("authChanged",t=>{const n=t?.data;n&&(Ae(n.profileId,n.auth),n.auth.status==="authenticated"&&!de.has(n.profileId)&&le.get(n.profileId)?.[0]()?.error&&ze(n.profileId,re()?.directory,!0))},{signal:r.signal}),Ee.on("usageChanged",t=>{const n=t?.data?.profileId,o=t?.data?.live;if(n&&o&&o.windows.length>0){const[i,a]=mt(n);(!i()||o.at>=i().at)&&a(o)}!n||!le.has(n)||te.has(n)||g().getUsage({profileId:n,cachedOnly:!0},R(re()?.directory)).then(i=>{if(r.signal.aborted||i.error||i.buckets.length===0||te.has(n))return;const a=le.get(n);!a||i.fetchedAt<(a[0]()?.fetchedAt??0)||a[1](i)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{ue()});function dr(t){const[n,o]=s.createSignal(void 0),[i,a]=s.createSignal(!1),d=`clm-defaults-${Math.random().toString(36).slice(2,8)}`;g().getChatDefaults({},R(t.directory)).then(m=>{r.signal.aborted||o(m)}).catch(()=>{});const u=async m=>{if(!i()){a(!0);try{const l=await g().setChatDefaults(m,R(t.directory));r.signal.aborted||o(l)}catch(l){r.toast.show({title:"Couldn't save the settings",description:N(l),variant:"error"})}finally{a(!1)}}};return(()=>{var m=Mr();return m.firstChild,e.insert(m,e.createComponent(s.Show,{get when(){return n()},get fallback(){return(()=>{var l=Ar(),w=l.firstChild;return e.insert(l,e.createComponent(r.ui.Loader,{size:"small"}),w),l})()},children:l=>[(()=>{var w=kt();return e.insert(w,e.createComponent(r.ui.Switch,{label:"OpenCode tools",description:"Subagents, questions and MCP from OpenCode, next to Claude Code's own tools.",get checked(){return l().codeMode},onChange:h=>{u({codeMode:h})},get disabled(){return i()}})),w})(),qr(),(()=>{var w=zr(),h=w.firstChild;return e.setAttribute(h,"id",`${d}-mode`),w})(),(()=>{var w=Lr();return e.setAttribute(w,"aria-labelledby",`${d}-mode`),e.insert(w,e.createComponent(s.For,{each:st,children:h=>(()=>{var $=Gt(),A=$.firstChild;return $.$$click=()=>{u({mode:h.id})},e.insert(A,()=>h.label),e.insert($,e.createComponent(s.Show,{get when(){return l().mode===h.id},get children(){var b=Vt();return e.insert(b,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),b}}),null),e.effect(b=>{var f=l().mode===h.id,c=i(),v=h.detail;return f!==b.e&&e.setAttribute($,"aria-pressed",b.e=f),c!==b.t&&($.disabled=b.t=c),v!==b.a&&e.setAttribute($,"title",b.a=v),b},{e:void 0,t:void 0,a:void 0}),$})()})),w})(),Er(),(()=>{var w=kt();return e.insert(w,e.createComponent(r.ui.Switch,{label:"Remember my last choice",description:"Your latest OpenCode tools and approval mode choice in a chat becomes the default for the next new chat.",get checked(){return l().remember},onChange:h=>{u({remember:h})},get disabled(){return i()}})),w})(),jr()]}),null),m})()}function yt(t){const[n,o]=s.createSignal(""),[i,a]=s.createSignal(null);let d;s.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const u=()=>Me(t.profileId)[0](),m=()=>ft(t.profileId)[0](),l=()=>Q(t.profileId)[0](),w=()=>{const f=u()?.status;return f==="unauthenticated"||f==="expired"},h=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:w()||!!(t.showWhenHealthy&&u()?.status==="authenticated")},$=async(f,c)=>{try{await r.system.copy(f),a(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&i()===c&&a(null)},1800)}catch(v){r.toast.show({title:"Copy failed",description:N(v),variant:"error"})}},A=async()=>{const f=n().trim();if(!f)return;await lr(t.profileId,f,t.directory)&&o("")},b=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||w()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return h()},get children(){var f=Br();return e.insert(f,e.createComponent(s.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return w()},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=Fe(),v=c.firstChild,S=v.nextSibling,E=S.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(E,(()=>{var z=e.memo(()=>!!u()?.accountEmail);return()=>z()?`Signed in as ${u().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=Fe(),v=c.firstChild,S=v.nextSibling,E=S.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(E,()=>Pt(l().phase)),e.insert(S,e.createComponent(s.Show,{get when(){return l()?.message},get children(){var z=_t();return e.insert(z,()=>l().message),z}}),null),c})(),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Le(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>cr(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=Fe(),v=c.firstChild,S=v.nextSibling,E=S.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>u()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(S,e.createComponent(s.Show,{get when(){return l()?.message??u()?.message},children:z=>(()=>{var B=_t();return e.insert(B,z),B})()}),null),c})(),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Le(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{we(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=Fe(),v=c.firstChild,S=v.nextSibling,E=S.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(s.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var v=Tr(),S=v.firstChild;return e.insert(S,c),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="cmd"?"check-small":"copy"},onClick:()=>{$(c(),"cmd")},get children(){return i()==="cmd"?"Copied":"Copy"}}),null),v})()}),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{we(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Le(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=Fe(),v=c.firstChild,S=v.nextSibling,E=S.firstChild;return e.insert(v,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(E,()=>Pt(l().phase)),e.insert(S,e.createComponent(s.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Pt(l().phase)},get children(){var z=_t();return e.insert(z,()=>l().message),z}}),null),c})(),e.createComponent(s.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var v=Ne();return e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="url"?"check-small":"copy"},onClick:()=>{$(c(),"url")},get children(){return i()==="url"?"Copied":"Copy"}}),null),v})()}),e.createComponent(s.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Rr();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:o,onSubmit:()=>{A()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{A()},children:"Submit"}),null),c}}),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{At(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var v=b(),S=w()||l()?.phase==="error"?"alert":void 0;return v!==c.e&&e.setAttribute(f,"data-tone",c.e=v),S!==c.t&&e.setAttribute(f,"role",c.t=S),c},{e:void 0,t:void 0}),f}})}function ur(t,n){k(o=>{const[i,a]=s.createSignal(!1),[d,u]=s.createSignal(!1),[m,l]=s.createSignal(null),w=async()=>{if(!d()){l(null),u(!0);try{const h=await g().removeProfile({profileId:t.id,deleteConfigDir:i()},R(n));X(h.profiles),Xe(h.profiles),Dt(h.removedId),await Ze(n),r.screen.current()?.composer.model()?.providerID===h.removedId&&h.profiles.length>0&&await bt(h.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:h.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(h){l(N(h))}finally{u(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var h=ot();return e.insert(h,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(h,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{w()},children:"Remove profile"}),null),h})()},get children(){var h=Fr(),$=h.firstChild,A=$.nextSibling;return e.insert($,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(A,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return i()},onChange:a,get disabled(){return d()}})),e.insert(h,e.createComponent(s.Show,{get when(){return i()},get children(){var b=Or(),f=b.firstChild,c=f.nextSibling,v=c.firstChild,S=v.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(S,()=>t.configDir),b}}),null),e.insert(h,e.createComponent(s.Show,{get when(){return m()},children:b=>(()=>{var f=Kt(),c=f.firstChild,v=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(v,b),f})()}),null),h}})})}function wt(t){const o=re()?.directory;ue(o),k(i=>{const a=t?.trim()??"",[d,u]=s.createSignal(a),[m,l]=s.createSignal(a?er(a):""),[w,h]=s.createSignal(!1),[$,A]=s.createSignal(""),[b,f]=s.createSignal(!0),[c,v]=s.createSignal(!0),[S,E]=s.createSignal(!1),[z,B]=s.createSignal(null),[F,je]=s.createSignal(null),[L,G]=s.createSignal(!1),Ce=s.createMemo(()=>{const _=new Set,y=new Set((D()??[]).map(I=>I.id)),P=o?{directory:o}:r.sessions.current()?.location;for(const I of ht()){const H=I.data.location.provider.list(P)??[];for(const K of H)y.has(K.id)||_.add(K.id)}return _}),Z=s.createMemo(()=>{const _=m().trim(),y=d().trim().length>0;return!_&&!y&&!w()?null:tr(_,D()??[],Ce())}),pe=s.createMemo(()=>{const _=$().trim();return _||rr(m(),D()??[],r.desktop?.os)}),me=()=>!S()&&d().trim().length>0&&tr(m(),D()??[],Ce())===null;s.createEffect(()=>{if(!L())return;const _=F();if(!_)return;const y=Q(_.id)[0]();y&&!y.active&&y.phase==="authenticated"&&(G(!1),i.close())});const $e=_=>{u(_),B(null),w()||l(er(_))},ge=_=>{h(!0),l(_.toLowerCase()),B(null)},Se=async()=>{if(r.desktop)try{const y=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];y&&(A(y),B(null))}catch(_){B(N(_))}},ne=async()=>{if(!me())return;const _=d().trim(),y=m().trim(),P=$().trim();B(null),E(!0);try{const I=await g().addProfile({name:_,id:y,...P?{configDir:P}:{}},R(o));X(I.profiles),Xe(I.profiles),Ae(I.profile.id,I.auth),await Ze(o),c()&&await bt(I.profile.id,o),r.toast.show({title:`Added ${I.profile.name}`,description:I.profile.configDir,variant:"success"}),b()&&I.auth.status!=="authenticated"?(je(I.profile),G(!0),Le(I.profile.id,o)):i.close()}catch(I){B(N(I))}finally{E(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!F())()?`Sign in to ${F().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!F())()?`Profile "${F().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!F()},get fallback(){return(()=>{var _=ot();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return i.close},get children(){return(()=>{const y=F()?.id;return y&&Q(y)[0]()?.active?"Skip for now":"Done"})()}})),_})()},get children(){var _=ot();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return S()},get onClick(){return i.close},children:"Cancel"}),null),e.insert(_,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return S()},get disabled(){return!me()},onClick:()=>{ne()},children:"Add profile"}),null),_}})},get children(){var _=Yt();return e.insert(_,e.createComponent(s.Show,{get when(){return F()},get fallback(){return[(()=>{var y=Nr();return y.firstChild,e.insert(y,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:$e,onSubmit:()=>{ne()},get disabled(){return S()},autofocus:!0}),null),y})(),(()=>{var y=Ur();return y.firstChild,e.insert(y,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return m()},onInput:ge,onSubmit:()=>{ne()},get disabled(){return S()},get invalid(){return!!Z()}}),null),e.insert(y,e.createComponent(s.Show,{get when(){return Z()},get fallback(){return Hr()},children:P=>(()=>{var I=Qr();return e.insert(I,P),I})()}),null),y})(),(()=>{var y=Wr(),P=y.firstChild,I=P.nextSibling,H=I.firstChild,K=I.nextSibling,rt=K.firstChild,nt=rt.nextSibling;return e.insert(H,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return rr(m(),D()??[],r.desktop?.os)},get value(){return $()},onInput:Ct=>{A(Ct),B(null)},get disabled(){return S()}})),e.insert(I,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return S()},onClick:()=>{Se()},children:"Browse"})}}),null),e.insert(nt,pe),y})(),(()=>{var y=kt();return e.insert(y,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return b()},onChange:f,get disabled(){return S()}}),null),e.insert(y,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:v,get disabled(){return S()}}),null),y})(),e.createComponent(s.Show,{get when(){return z()},children:y=>(()=>{var P=Kt(),I=P.firstChild,H=I.nextSibling;return e.insert(I,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(H,y),P})()})]},children:y=>[(()=>{var P=Vr(),I=P.firstChild,H=I.firstChild,K=H.nextSibling;return e.insert(H,()=>y().name),e.insert(K,()=>y().id),P})(),(()=>{var P=Gr();return e.insert(P,()=>y().configDir),P})(),e.createComponent(yt,{get profileId(){return y().id},directory:o,showWhenHealthy:!0})]})),_}})})}function zt(){const n=re()?.directory;k(o=>{const[i,a]=s.createSignal(!1),[d,u]=s.createSignal(null),m=async $=>{a(!0);try{await ue(n,!0),await we(void 0,n,$)}finally{a(!1)}};queueMicrotask(()=>{m(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,w=async $=>{if(!d()){u($);try{await bt($,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{u(null)}}},h=async $=>{if(r.desktop)try{await r.desktop.reveal($)||r.toast.show({title:"Profile folder does not exist on disk yet",description:$,variant:"default"})}catch(A){r.toast.show({title:"Could not reveal folder",description:N(A),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var $=ot();return e.insert($,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return i()},onClick:()=>{m(!0)},children:"Refresh"}),null),e.insert($,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),wt()},children:"Add profile"}),null),e.insert($,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),$})()},get children(){var $=Yt();return e.insert($,e.createComponent(s.Show,{get when(){return D()!==void 0},get fallback(){return(()=>{var A=Yr(),b=A.firstChild;return e.insert(A,e.createComponent(r.ui.Loader,{size:"small"}),b),A})()},get children(){return e.createComponent(s.Show,{get when(){return(D()??[]).length>0},get fallback(){return Jr()},get children(){var A=Kr();return e.insert(A,e.createComponent(s.For,{get each(){return(D()??[]).map(b=>b.id)},children:b=>{const f=()=>vt(b),c=()=>Me(b)[0]()??f()?.auth,v=()=>Q(b)[0](),S=()=>$n(c()?.status),E=()=>Sn(f()?.source),z=()=>l()===b,B=()=>f()?.source==="config",F=()=>B()||f()?.removable===!1,je=()=>{const L=v();return L?L.active||L.phase==="tty_required"||L.phase==="error"||L.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:L=>(()=>{var G=Xr(),Ce=G.firstChild,Z=Ce.firstChild,pe=Z.firstChild,me=pe.firstChild,$e=me.nextSibling,ge=$e.nextSibling,Se=ge.nextSibling,ne=pe.nextSibling,_=ne.firstChild,y=Z.nextSibling;return e.insert(me,()=>L().name),e.insert($e,()=>L().id),e.insert(ge,()=>S().label),e.insert(pe,e.createComponent(s.Show,{get when(){return E()},children:P=>(()=>{var I=Xt();return e.insert(I,P),I})()}),Se),e.insert(Se,()=>nr(L().autoCompactWindow)),e.insert(Z,e.createComponent(s.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var P=Jt();return e.insert(P,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),P}}),ne),e.insert(_,()=>L().configDir),e.insert(ne,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${L().name}`},size:"small",variant:"ghost-muted",onClick:()=>{h(L().configDir)}})}})}}),null),e.insert(y,e.createComponent(r.ui.Button,{size:"small",get variant(){return z()?"neutral":"contrast"},get icon(){return z()?"check-small":void 0},get busy(){return d()===L().id},get disabled(){return z()||!r.screen.current()},onClick:()=>{w(L().id)},get children(){return z()?"In use":"Use"}}),null),e.insert(y,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!v()?.active},onClick:()=>{Le(L().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(y,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return F()},onClick:()=>ur(L(),n),children:"Remove"}),null),e.insert(G,e.createComponent(s.Show,{get when(){return F()},get children(){var P=Jt();return e.insert(P,()=>B()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),P}}),null),e.insert(G,e.createComponent(s.Show,{get when(){return je()},get children(){return e.createComponent(yt,{get profileId(){return L().id},directory:n})}}),null),e.effect(P=>{var I=z()?"true":"false",H=S().tone,K=L().configDir;return I!==P.e&&e.setAttribute(G,"data-active",P.e=I),H!==P.t&&e.setAttribute(ge,"data-tone",P.t=H),K!==P.a&&e.setAttribute(_,"title",P.a=K),P},{e:void 0,t:void 0,a:void 0}),G})()})}})),A}})}}),null),e.insert($,e.createComponent(dr,{directory:n}),null),$}})})}function pr(t){const n=s.createUniqueId(),[o,i]=s.createSignal(null),[a,d]=s.createSignal(null),[u,m]=s.createSignal(!1),[l,w]=s.createSignal(null),[h,$]=s.createSignal(Date.now());let A=s.untrack(()=>{const p=t.screen.composer.model()?.providerID;return et(p)?p:""});const b=()=>{const p=t.screen.composer.model()?.providerID;return et(p)?(A=p,p):A},f=()=>t.session.id,c=()=>t.session.directory,v=()=>{const p=b();return p?pt(f(),p)[0]():void 0},S=()=>{const p=b();return p?gt(p)[0]():void 0},E=()=>{const p=b();return p?It(p)[0]():!1},z=()=>{const p=b();return p?Me(p)[0]():void 0},B=()=>{const p=b();return p?Q(p)[0]():void 0};s.createEffect(()=>{const p=f(),q=b(),T=c();q&&s.untrack(()=>{ue(T),tt(p,q,T,!0),we(q,T,!1),ze(q,T,!1).then(()=>{r.signal.aborted||$(Date.now())})})});const F=()=>v()?.mode??"auto",je=()=>st.find(p=>p.id===F())??st[1],L=()=>{const p=b();return p?vt(p):void 0},G=()=>{const p=b();return p?V(p,v()):"Claude"},Ce=()=>nr(v()?.autoCompactWindow??L()?.autoCompactWindow),Z=()=>{const p=z()?.status;return p==="unauthenticated"||p==="expired"},pe=()=>{const p=v();return p?.busy?"busy":B()?.active||Z()?"warning":p?.lastError?"error":p?.connected?"connected":"idle"},me=()=>{const p=v();return p?.busy?"Running":B()?.active?"Signing in":Z()?"Sign in required":p?.lastError?"Error":p?.connected?"Connected":"Standby"},$e=()=>{const p=L()?.configDir,q=z()?.accountEmail;return`${G()} — ${me()}${q?` · ${q}`:""}${p?` (${p})`:""}`},ge=()=>l()??v()?.lastError??null,Se=()=>Z()||B()?.active?null:wn(S()?.credentialExpiresAt??z()?.credentialExpiresAt,h()),ne=async p=>{const q=b();if(!q||o()!==null||F()===p)return;const T=f(),oe=c();w(null),i(p);const fe=ae(T,q),Y=De(fe);try{const ee=await g().setMode({sessionID:T,profileId:q,mode:p},R(oe));qe(T,q,ee,Y)}catch(ee){w(N(ee))}finally{i(null)}},_=()=>v()?.chrome??!1,y=()=>v()?.codeModeEnabled??!0,P=()=>v()?.relayedToolCount??0,I=async p=>{const q=b();if(!q||a()!==null||y()===p)return;const T=f(),oe=c();w(null),d(p);const fe=ae(T,q),Y=De(fe);try{const ee=await g().setCodeMode({sessionID:T,profileId:q,enabled:p},R(oe));qe(T,q,ee,Y)}catch(ee){w(N(ee))}finally{d(null)}},H=async()=>{const p=b();if(!p||u())return;const q=f(),T=c();w(null),m(!0);const oe=ae(q,p),fe=De(oe);try{const Y=await g().resetSession({sessionID:q,profileId:p},R(T));qe(q,p,Y,fe),r.toast.show({title:`${V(p,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){w(N(Y))}finally{m(!1)}},K=()=>{const p=b();!p||E()||ze(p,c(),!0).then(()=>{r.signal.aborted||$(Date.now())})},rt=`${n}-mode`,nt=`${n}-mode-hint`,Ct=`${n}-codemode-hint`;return(()=>{var p=en(),q=p.firstChild,T=q.firstChild,oe=T.firstChild,fe=oe.nextSibling,Y=T.nextSibling,ee=Y.firstChild,Re=q.nextSibling,Et=Re.firstChild,gr=Et.firstChild,$t=Et.nextSibling,jt=$t.nextSibling,St=Re.nextSibling,Rt=St.firstChild,fr=Rt.nextSibling,Bt=St.nextSibling,Tt=Bt.firstChild,hr=Tt.firstChild,it=hr.nextSibling,vr=it.firstChild,br=Tt.nextSibling,Ot=Bt.nextSibling,xt=Ot.firstChild;return e.insert(fe,G),e.insert(Y,e.createComponent(s.Show,{get when(){return z()?.subscriptionType},children:x=>(()=>{var M=Xt();return e.insert(M,x),M})()}),ee),e.insert(ee,Ce),e.insert(p,e.createComponent(s.Show,{get when(){return b()},children:x=>e.createComponent(yt,{get profileId(){return x()},get directory(){return c()}})}),Re),e.insert(p,e.createComponent(s.Show,{get when(){return ge()},children:x=>(()=>{var M=tn(),O=M.firstChild,j=O.nextSibling;return e.insert(O,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(j,x),e.effect(()=>e.setAttribute(M,"title",x())),M})()}),Re),e.insert(p,e.createComponent(s.Show,{get when(){return Se()},children:x=>(()=>{var M=rn(),O=M.firstChild,j=O.nextSibling;return e.insert(O,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(j,x),e.effect(()=>e.setAttribute(M,"title",x())),M})()}),Re),e.setAttribute(gr,"id",rt),e.setAttribute($t,"aria-labelledby",rt),e.insert($t,e.createComponent(s.For,{each:st,children:x=>{const M=()=>F()===x.id,O=()=>o()===x.id;return(()=>{var j=Gt(),at=j.firstChild;return j.$$click=()=>{ne(x.id)},e.setAttribute(j,"aria-describedby",nt),e.insert(at,()=>x.label),e.insert(j,e.createComponent(s.Show,{get when(){return!O()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return M()},get children(){var J=Vt();return e.insert(J,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),J}})}}),null),e.effect(J=>{var xe=M(),Be=o()!==null;return xe!==J.e&&e.setAttribute(j,"aria-pressed",J.e=xe),Be!==J.t&&(j.disabled=J.t=Be),J},{e:void 0,t:void 0}),j})()}})),e.setAttribute(jt,"id",nt),e.insert(jt,()=>je().detail),e.insert(Rt,e.createComponent(r.ui.Switch,{get label(){return e.memo(()=>!!(P()>0&&y()))()?`OpenCode tools (${P()})`:"OpenCode tools"},description:"Subagents, questions, MCP",get checked(){return y()},onChange:x=>{I(x)},get disabled(){return a()!==null}})),e.setAttribute(fr,"id",Ct),e.insert(St,e.createComponent(s.Show,{get when(){return _()},get children(){var x=Zr(),M=x.firstChild;return e.insert(x,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"}),M),x}}),null),it.$$click=K,e.insert(it,e.createComponent(s.Show,{get when(){return E()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),vr),e.insert(br,e.createComponent(s.Show,{get when(){return S()},get fallback(){return(()=>{var x=Zt();return e.insert(x,()=>E()?"Loading quota...":"Click Refresh to load quota."),x})()},children:x=>e.createComponent(s.Show,{get when(){return e.memo(()=>!x().error)()&&x().buckets.length>0},get fallback(){return(()=>{var M=Zt();return e.insert(M,()=>x().error??"No quota data available."),M})()},get children(){return[e.createComponent(s.For,{get each(){return x().buckets},children:M=>{const O=Math.max(0,Math.min(100,Math.round(M.usedPercent))),j=yn(O),at=lt(M.resetLabel);return(()=>{var J=on(),xe=J.firstChild,Be=xe.firstChild,Ft=Be.firstChild,yr=xe.nextSibling,Nt=yr.firstChild;return e.insert(Be,()=>M.label,Ft),e.insert(Ft,`${O}% used`),e.insert(xe,e.createComponent(s.Show,{when:at,get children(){var Ut=an();return e.insert(Ut,at),Ut}}),null),e.setAttribute(Nt,"data-tone",j),e.setStyleProperty(Nt,"width",`${O}%`),J})()}}),e.createComponent(s.Show,{get when(){return x().activity.length>0},get children(){var M=nn();return e.insert(M,e.createComponent(s.For,{get each(){return x().activity},children:O=>(()=>{var j=sn();return e.insert(j,()=>or(O)),j})()})),M}})]}})})),e.insert(Ot,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return u()},class:"clm-action-btn",onClick:()=>{H()},children:"Reset session"}),xt),e.insert(xt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),wt()},children:"Add profile"}),null),e.insert(xt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),zt()},children:"Manage"}),null),e.effect(x=>{var M=$e(),O=pe(),j=E();return M!==x.e&&e.setAttribute(q,"title",x.e=M),O!==x.t&&e.setAttribute(oe,"data-state",x.t=O),j!==x.a&&(it.disabled=x.a=j),x},{e:void 0,t:void 0,a:void 0}),p})()}const mr=t=>{const[n]=s.untrack(()=>mt(t)),[o]=s.untrack(()=>gt(t)),i=n(),a=o(),d=!!(i&&i.windows.length>0);if(a&&!a.error&&a.buckets.length>0&&(!d||a.fetchedAt>=i.at))return{percent:Math.max(...a.buckets.map(u=>u.usedPercent)),lines:a.buckets.map(u=>{const m=lt(u.resetLabel);return`${u.label}: ${Math.round(u.usedPercent)}% used${m?`, ${m}`:""}`})};if(i&&i.windows.length>0)return{percent:Math.max(...i.windows.map(u=>u.usedPercent)),lines:i.windows.map(u=>{const m=bn[u.name]??u.name.replace(/_/g," "),l=u.resetLabel?lt(u.resetLabel):"";return`${m}: ${u.usedPercent}% used${l?`, ${l}`:""}`})}};r.add(he.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!et(n))return;const o=t.session.id,i=t.session.directory,[a]=s.untrack(()=>pt(o,n)),[d]=s.untrack(()=>Me(n)),[u]=s.untrack(()=>Q(n));sr(o,n,i);const m=a(),l=d(),w=u(),h=m?.mode??"auto",$=V(n,m),A=l?.status==="unauthenticated"||l?.status==="expired",b=pn[h];let f,c="Standby";m?.busy?(f="success",c="Running"):w?.active?(f="warning",c="Signing in..."):A?(f="warning",c="Sign in required"):m?.lastError?(f="danger",c="Error"):m?.connected&&(f="success",c="Connected");const v=`${$} — ${c}`,S=mr(n);if(!S)return{icon:"brain",label:b,title:v,tone:f};const E=Math.min(100,Math.max(0,Math.round(S.percent/He)*He)),z=S.percent>=90?"danger":S.percent>=75?"warning":void 0;return{icon:r.icons[`quota${E}`]??"brain",label:S.percent>=75?`${Math.round(S.percent)}% · ${b}`:b,title:`${v}
${S.lines.join(`
`)}`,tone:z??f}},menu:t=>pr(t)});const Lt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(et(n))return n;const o=await ue(t)??D()??[];if(o.length!==0)return o.length===1?o[0].id:s.runWithOwner(C,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(i=>({title:i.name,description:i.configDir,value:i.id}))}))};return r.add(he.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";wt(n||void 0)}})),r.add(he.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{zt()}})),r.add(he.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=re();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await Lt(t.directory);if(!n)return;const o=ae(t.sessionID,n),i=De(o);try{const a=await g().resetSession({sessionID:t.sessionID,profileId:n},R(t.directory));qe(t.sessionID,n,a,i),r.toast.show({title:`${V(n,a)} session reset`,variant:"success"})}catch(a){r.toast.show({title:"Failed to reset Claude session",description:N(a),variant:"error"})}}})),r.add(he.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=re(),n=await Lt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=V(n,void 0),i=r.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const a=await ze(n,t?.directory,!0);if(!a||r.signal.aborted)return;r.toast.show({title:a.error?`${o} quota error`:`${o} Quota & Resets`,description:Cn(a),variant:a.error?"error":"default",duration:1e4})}catch(a){r.toast.show({title:`${o} quota error`,description:N(a),variant:"error"})}finally{i.dismiss()}}})),()=>{for(const t of qt)try{t()}catch{}for(const t of ie.values())try{t.dismiss()}catch{}ie.clear(),de.clear(),ve.clear(),be.clear(),_e.clear(),Pe.clear(),Qe.clear(),Ve.clear(),Ge.clear(),le.clear(),ct.clear(),te.clear(),Ye.clear(),ut.clear(),Ie.clear(),ye.clear(),ce.clear(),Je.clear()}}});e.delegateEvents(["click"]);exports.default=_n;
