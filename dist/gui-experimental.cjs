"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),pe=require("@opencode/plugin/gui"),Mr=require("@opencode/plugin/rpc"),W={anyOf:[{type:"string"},{type:"null"}]},gr={anyOf:[{type:"number"},{type:"null"}]},nr={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:gr,resetLabel:W},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},fr={type:"string",enum:["auto","accept-edits","default","plan"]},Ar={type:"string",enum:["default","discovered","config","custom"]},qr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},He={type:"object",properties:{status:qr,accountEmail:W,subscriptionType:W,credentialExpiresAt:W,checkedAt:gr,message:W},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Oe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:Ar,removable:{type:"boolean"},auth:He},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},zr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Lr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Er={type:"object",properties:{profileId:{type:"string"},status:Lr,auth:He,authUrl:W,commandHint:W,message:W},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},ir={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},Fe={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:fr,chrome:{type:"boolean"},codeModeEnabled:{type:"boolean"},relayedToolCount:{type:"number"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:W,autoCompactWindow:{type:"number"},lastError:W},required:["sessionID","profileId","profileName","mode","chrome","codeModeEnabled","relayedToolCount","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},Rr={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},jr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},Tr={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:Rr},activity:{type:"array",items:jr},credentialExpiresAt:W,error:W},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Br=Mr.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Oe}},required:["profiles"],additionalProperties:!1}},getState:{input:ir,output:Fe},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:fr},required:["sessionID","profileId","mode"],additionalProperties:!1},output:Fe},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Fe},setCodeMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:Fe},resetSession:{input:ir,output:Fe},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:Tr},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[nr,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Oe,profiles:{type:"array",items:Oe},auth:He},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Oe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:He},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Er},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Oe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:zr,authUrl:W,commandHint:W,message:W},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:He},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:nr},required:["profileId"],additionalProperties:!1}}}});var _t=e.template("<p class=clm-auth-sub>"),Ne=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Or=e.template("<div class=clm-code-row>"),Ue=e.template("<div class=clm-auth-actions>"),Fr=e.template("<div class=clm-auth-box>"),Nr=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),Ur=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),Wr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),it=e.template("<div class=clm-dlg-footer>"),ar=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),or=e.template("<div class=clm-dlg>"),Hr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Qr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Vr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Gr=e.template("<div class=clm-switch-group>"),Kr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),Jr=e.template("<p class=clm-field-error>"),Yr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Xr=e.template('<p class="clm-field-hint clm-mono">'),Zr=e.template("<div class=clm-profile-list>"),en=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),tn=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),sr=e.template("<p class=clm-field-hint>"),rn=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),lr=e.template("<span class=clm-chip>"),nn=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Tools</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Claude in Chrome</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),an=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),on=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Pt=e.template("<span class=clm-check-icon aria-hidden=true>"),It=e.template("<button type=button class=clm-seg-btn><span>"),cr=e.template("<p class=clm-hint>"),sn=e.template("<div class=clm-usage-footer>"),ln=e.template("<span class=clm-usage-reset>"),cn=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),dn=e.template("<span>");const We=1e4,un=4e5,pn=10080*60*1e3,mn=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,gn=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),fn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},Dt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],hn=[{enabled:!1,label:"Pure Claude"},{enabled:!0,label:"Code Mode"}],vn=[{enabled:!1,label:"Off"},{enabled:!0,label:"On"}];function U(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const b=r.message;if(typeof b=="string"&&b.trim().length>0)return b}try{const b=JSON.stringify(r);return b===void 0?String(r):b}catch{return String(r)}}function bn(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function yn(r){const b=/^claude(\d+)$/.exec(r);return b?`Claude ${b[1]}`:r==="claude"?"Claude":r}function dr(r){const k=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(k.length===0)return"";let g;return k[0]==="claude"?k.length===1?g="claude":k.length===2&&/^\d+$/.test(k[1])?g=`claude${k[1]}`:g=k.join("-"):k[0].startsWith("claude")?g=k.join("-"):g=`claude-${k.join("-")}`,g.slice(0,48).replace(/-+$/,"")}function ur(r,b,k){const g=r.trim();return g?g==="claude"||g==="claude-agent"?`ID "${g}" is reserved so the built-in Claude Agent remains untouched.`:b.some(A=>A.id===g)?`A Claude profile with ID "${g}" already exists.`:gn.has(g)||k.has(g)?`ID "${g}" conflicts with a built-in OpenCode provider.`:g.length<2||g.length>48?"Profile ID must be between 2 and 48 characters.":mn.test(g)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function pr(r,b,k){const g=r.trim()||"claude-custom",A=g.startsWith("claude")?`.${g}`:`.claude-${g}`;for(const ee of b){const H=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(ee.configDir);if(H&&H[1])return`${H[1]}${H[2]}${A}`}return k==="windows"?`~\\${A}`:`~/${A}`}function mr(r){const b=typeof r=="number"&&Number.isFinite(r)&&r>0?r:un;return b>=1e3?`${Math.round(b/1e3)}k`:String(b)}function wn(r){const b=r.trim().replace(/^resets\s+/i,"");if(!b)return"";let k="";try{k=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(k){const g=` (${k})`;if(b.toLowerCase().endsWith(g.toLowerCase()))return b.slice(0,-g.length).trim()}return b}function at(r){const b=wn(r);return b?`resets ${b}`:""}const Qe=5;function Cn(r){const b='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(r<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${b}</svg>`;if(r>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${b}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const k=2.375,g=2*Math.PI*k,A=(r/100*g).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${b}<circle cx="8" cy="8" r="${k}" fill="none" stroke="currentColor" stroke-width="${2*k}" stroke-dasharray="${A} ${g.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const $n=Object.fromEntries(Array.from({length:100/Qe+1},(r,b)=>[`quota${b*Qe}`,Cn(b*Qe)])),Sn={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function xn(r){return r>=90?"low":r>=75?"warn":"ok"}function hr(r){const b=r.requests.toLocaleString("en-US"),k=r.sessions.toLocaleString("en-US"),g=r.sessions===1?"session":"sessions";return`${r.window}: ${b} req · ${k} ${g}`}function kn(r,b){if(!r)return null;const k=Date.parse(r);if(!Number.isFinite(k))return null;const g=k-b;if(g>pn)return null;if(g<=0)return"Claude credentials expired. Sign in again to continue.";const A=Math.max(1,Math.ceil(g/6e4)),ee=Math.floor(A/1440),H=Math.ceil(A/60),me=ee>=1?`${ee} ${ee===1?"day":"days"}`:H>=1?`${H} ${H===1?"hour":"hours"}`:`${A}m`,Me=new Date(k).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${me} (${Me}).`}function _n(r){if(r.error)return r.error;const b=r.buckets.map(k=>{const g=Math.max(0,Math.min(100,Math.round(k.remainingPercent))),A=at(k.resetLabel);return`${k.label}: ${g}% left${A?` · ${A}`:""}`});return r.activity.length>0&&b.push(r.activity.map(hr).join(" · ")),b.length>0?b.join(`
`):"No quota data available."}function Pn(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function In(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function Dn(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function Mt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const Mn=`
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
`,An=pe.Plugin.define({icons:$n,setup(r){r.add(pe.Style,Mn);const b=s.getOwner(),k=(t,n)=>s.runWithOwner(b,()=>r.dialogs.open(t,n)),g=()=>r.client.rpc(Br),[A,ee]=s.createSignal(void 0);let H=null,me=0,Me=0;const xe=new Map,ke=new Set,Ae=new Set,qe=new Map,Ve=new Map,Ge=new Map,Ke=new Map,ge=new Map,ot=new Map,st=new Map,Je=new Set,ae=new Map,Ye=new Map,lt=new Map,ze=new Set,_e=new Set,fe=new Map,Xe=new Map,he=new Map,de=new Map,te=(t,n)=>`${t}\0${n}`,ve=t=>{const n=(Ve.get(t)??0)+1;return Ve.set(t,n),n},ct=(t,n)=>{const o=te(t,n);let a=xe.get(o);return a||(a=s.createSignal(void 0),xe.set(o,a)),a},dt=t=>{let n=st.get(t);return n||(n=s.createSignal(void 0),st.set(t,n)),n},ut=t=>{let n=ge.get(t);return n||(n=s.createSignal(void 0),ge.set(t,n)),n},At=t=>{let n=ot.get(t);return n||(n=s.createSignal(!1),ot.set(t,n)),n},Le=t=>{let n=Ye.get(t);return n||(n=s.createSignal(void 0),Ye.set(t,n)),n},pt=t=>{let n=lt.get(t);return n||(n=s.createSignal(!1),lt.set(t,n)),n},J=t=>{let n=Xe.get(t);return n||(n=s.createSignal(void 0),Xe.set(t,n)),n},Ee=(t,n)=>{const[,o]=Le(t);ze.add(t),fe.delete(t),o(n)},Ze=t=>{for(const n of t)n.auth&&Ee(n.id,n.auth)},qt=t=>{ze.delete(t),fe.delete(t),Ye.get(t)?.[1](void 0),Xe.get(t)?.[1](void 0),ge.get(t)?.[1](void 0),st.get(t)?.[1](void 0),Je.delete(t),de.get(t)?.dismiss(),de.delete(t);const n=`\0${t}`;for(const o of ke)o.endsWith(n)&&ke.delete(o);for(const o of xe.keys())o.endsWith(n)&&xe.get(o)?.[1](void 0)},O=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),re=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},mt=()=>{const t=new Set,n=[],o=r.sessions.current()?.server;o&&(t.add(o.id),n.push(o));for(const a of r.servers.list()){if(t.has(a))continue;const i=r.servers.get(a);i?.builtin&&(t.add(a),n.push(i))}if(n.length===0)for(const a of r.servers.list()){const i=r.servers.get(a);if(i){n.push(i);break}}return n},et=async t=>{const n=mt(),o=r.sessions.current()?.location,a=[];t&&a.push({directory:t}),o&&o.directory!==t&&a.push(o),a.length===0&&a.push(void 0),await Promise.all(n.flatMap(i=>a.map(async d=>{try{i.data.location.provider.invalidate(d),i.data.location.model.invalidate(d),await Promise.all([i.data.location.provider.sync(d),i.data.location.model.sync(d)])}catch{}})))},be=(t,n=!1)=>{const o=s.untrack(A);if(!n&&o!==void 0)return Promise.resolve(o);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&H)return H;if(!n&&me>0&&Date.now()-me<We)return Promise.resolve(void 0);const a=++Me,i=g().listProfiles({},O(t)).then(d=>r.signal.aborted||a!==Me?s.untrack(A):(me=0,ee(d.profiles),Ze(d.profiles),d.profiles)).catch(()=>{a===Me&&(me=Date.now())}).finally(()=>{H===i&&(H=null)});return H=i,i},tt=t=>{if(!t)return!1;const n=A();return n===void 0?bn(t):n.some(o=>o.id===t)},gt=t=>A()?.find(n=>n.id===t),Y=(t,n)=>{if(n?.profileName)return n.profileName;const o=gt(t);return o?.name?o.name:yn(t)},ye=(t,n,o,a)=>{const i=te(t,n);if(a!==void 0){const u=Ge.get(i)??0;if(a<u)return;Ge.set(i,a)}else Ge.set(i,Ve.get(i)??0);const[,d]=ct(t,n);ke.add(i),qe.delete(i),d(o)},rt=(t,n,o,a=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const i=te(t,n);if(!a){if(ke.has(i)||Ae.has(i))return Promise.resolve();const m=qe.get(i);if(m!==void 0&&Date.now()-m<We)return Promise.resolve()}const d=ve(i);Ae.add(i);const u=g().getState({sessionID:t,profileId:n},O(o)).then(m=>{r.signal.aborted||ye(t,n,m,d)}).catch(()=>{qe.set(i,Date.now())}).finally(()=>{Ae.delete(i)});return Ke.set(i,u),u.finally(()=>{Ke.get(i)===u&&Ke.delete(i)}),u},Pe=(t,n,o=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=t??"*";if(!o){if(t&&ze.has(t)||_e.has(a))return Promise.resolve(void 0);const i=fe.get(a);if(i!==void 0&&Date.now()-i<We)return Promise.resolve(void 0)}return _e.add(a),t&&pt(t)[1](!0),g().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},O(n)).then(i=>{if(!r.signal.aborted){fe.delete(a);for(const d of i.statuses)Ee(d.profileId,d.auth);return i}}).catch(()=>{fe.set(a,Date.now())}).finally(()=>{_e.delete(a),t&&pt(t)[1](!1)})},vr=(t,n,o)=>{if(!t||!n)return;const a=te(t,n),i=!ke.has(a)&&!Ae.has(a)&&(()=>{const u=qe.get(a);return u===void 0||Date.now()-u>=We})(),d=!ze.has(n)&&!_e.has(n)&&!_e.has("*")&&(()=>{const u=fe.get(n);return u===void 0||Date.now()-u>=We})();Je.has(n)||(Je.add(n),queueMicrotask(()=>{g().getLiveQuota({profileId:n},O(o)).then(u=>{const[m,l]=dt(n);u.live&&u.live.windows.length>0&&(!m()||u.live.at>m().at)&&l(u.live)}).catch(()=>Je.delete(n))})),!(!i&&!d)&&queueMicrotask(()=>{s.untrack(()=>{be(o),i&&rt(t,n,o,!1),d&&Pe(n,o,!1)})})},Re=(t,n,o=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const a=ae.get(t);if(a&&!o)return a;const[,i]=ut(t),[,d]=At(t);d(!0);const u=g().getUsage({profileId:t,force:o},O(n)).then(m=>{if(!r.signal.aborted)return ae.get(t)===u&&i(m),m}).catch(m=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(m)};return ae.get(t)===u&&i(l),l}).finally(()=>{ae.get(t)===u&&(ae.delete(t),d(!1))});return ae.set(t,u),u},zt=async(t,n)=>{const o=re(),a=n??o?.directory,i=[Pe(t,a,!0),be(a,!0),Re(t,a,!0)],d=new Set;o&&(d.add(o.sessionID),i.push(rt(o.sessionID,t,a,!0)));const u=`\0${t}`;for(const m of xe.keys()){if(!m.endsWith(u))continue;const l=m.slice(0,-u.length);!l||d.has(l)||(d.add(l),i.push(rt(l,t,a,!0)))}await Promise.all(i)},ft=async(t,n)=>{const o=r.screen.current();if(!o)return!1;const a=()=>{const i=o.composer.model(),d=r.sessions.current()?.server??mt()[0],u=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(u)??[]).filter(C=>C.providerID===t),q=[];i?.modelID&&l.some(C=>(C.modelID??C.id)===i.modelID)&&q.push(i.modelID);for(const C of l){const $=C.modelID??C.id;$&&!q.includes($)&&q.push($)}for(const C of["claude-opus-5-5","claude-sonnet-5-5"])q.includes(C)||q.push(C);for(const C of q)if(o.composer.setModel({providerID:t,modelID:C}))return!0;return!1};return a()?!0:(await et(n),a())},Lt=async(t,n)=>{const[o,a]=J(t),i=s.untrack(o);i&&a({...i,cancelling:!0});try{await g().cancelLogin({profileId:t},O(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:U(d),variant:"error"})}finally{const d=s.untrack(o);d&&d.cancelling&&a({...d,cancelling:!1})}},br=async(t,n,o)=>{const a=n.trim();if(!a)return!1;const[i,d]=J(t),u=s.untrack(i);u&&d({...u,submittingCode:!0});try{const m=await g().submitLoginCode({profileId:t,code:a},O(o));if(!m.submitted){const l=s.untrack(i);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return m.submitted}catch(m){const l=s.untrack(i);return l&&d({...l,submittingCode:!1,message:U(m)}),!1}finally{const m=s.untrack(i);m&&m.submittingCode&&d({...m,submittingCode:!1})}},yr=t=>{const[n,o]=J(t),a=s.untrack(n);a&&!a.active&&o(void 0)},je=(t,n,o)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=he.get(t);if(a)return a;const i=Y(t,void 0),[,d]=J(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),de.get(t)?.dismiss();const u=r.toast.show({title:`Signing in to ${i}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{Lt(t,n)}}]});de.set(t,u);const m=g().loginProfile({profileId:t},O(n)).then(async l=>{if(!r.signal.aborted){if(Ee(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await zt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${Y(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${Y(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${Y(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${Y(l.profileId,void 0)} sign-in timed out`:`${Y(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const q=U(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:q,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${i} sign-in failed`,description:q,variant:"error"})}).finally(()=>{he.get(t)===m&&he.delete(t),de.get(t)===u&&de.delete(t),u.dismiss()});return he.set(t,m),m},Et=[],Te=g().events;Te?.on&&Et.push(Te.on("profilesChanged",t=>{const n=t?.data;n&&(me=0,ee(n.profiles),Ze(n.profiles),n.reason==="removed"&&qt(n.profileId),et(re()?.directory))},{signal:r.signal}),Te.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[o,a]=J(n.profileId),i=s.untrack(o),d=Dn(n.phase),u=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?i?.authUrl??null:null);a({profileId:n.profileId,active:d,phase:n.phase,authUrl:u,commandHint:n.commandHint??(n.phase==="tty_required"?i?.commandHint??null:null),message:n.message,submittingCode:d?i?.submittingCode??!1:!1,cancelling:d?i?.cancelling??!1:!1}),n.phase==="authenticated"&&!he.has(n.profileId)&&zt(n.profileId,re()?.directory)},{signal:r.signal}),Te.on("authChanged",t=>{const n=t?.data;n&&(Ee(n.profileId,n.auth),n.auth.status==="authenticated"&&!he.has(n.profileId)&&ge.get(n.profileId)?.[0]()?.error&&Re(n.profileId,re()?.directory,!0))},{signal:r.signal}),Te.on("usageChanged",t=>{const n=t?.data?.profileId,o=t?.data?.live;if(n&&o&&o.windows.length>0){const[a,i]=dt(n);(!a()||o.at>=a().at)&&i(o)}!n||!ge.has(n)||ae.has(n)||g().getUsage({profileId:n,cachedOnly:!0},O(re()?.directory)).then(a=>{if(r.signal.aborted||a.error||a.buckets.length===0||ae.has(n))return;const i=ge.get(n);!i||a.fetchedAt<(i[0]()?.fetchedAt??0)||i[1](a)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{be()});function ht(t){const[n,o]=s.createSignal(""),[a,i]=s.createSignal(null);let d;s.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const u=()=>Le(t.profileId)[0](),m=()=>pt(t.profileId)[0](),l=()=>J(t.profileId)[0](),q=()=>{const f=u()?.status;return f==="unauthenticated"||f==="expired"},C=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:q()||!!(t.showWhenHealthy&&u()?.status==="authenticated")},$=async(f,c)=>{try{await r.system.copy(f),i(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&a()===c&&i(null)},1800)}catch(v){r.toast.show({title:"Copy failed",description:U(v),variant:"error"})}},R=async()=>{const f=n().trim();if(!f)return;await br(t.profileId,f,t.directory)&&o("")},L=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||q()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return C()},get children(){var f=Fr();return e.insert(f,e.createComponent(s.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return q()},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=Ne(),v=c.firstChild,h=v.nextSibling,z=h.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(z,(()=>{var j=e.memo(()=>!!u()?.accountEmail);return()=>j()?`Signed in as ${u().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=Ne(),v=c.firstChild,h=v.nextSibling,z=h.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(z,()=>Mt(l().phase)),e.insert(h,e.createComponent(s.Show,{get when(){return l()?.message},get children(){var j=_t();return e.insert(j,()=>l().message),j}}),null),c})(),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{je(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>yr(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),v=c.firstChild,h=v.nextSibling,z=h.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(z,()=>u()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(h,e.createComponent(s.Show,{get when(){return l()?.message??u()?.message},children:j=>(()=>{var F=_t();return e.insert(F,j),F})()}),null),c})(),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{je(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{Pe(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),v=c.firstChild,h=v.nextSibling,z=h.firstChild;return e.insert(v,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(z,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(s.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var v=Nr(),h=v.firstChild;return e.insert(h,c),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{$(c(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),v})()}),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{Pe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{je(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=Ne(),v=c.firstChild,h=v.nextSibling,z=h.firstChild;return e.insert(v,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(z,()=>Mt(l().phase)),e.insert(h,e.createComponent(s.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==Mt(l().phase)},get children(){var j=_t();return e.insert(j,()=>l().message),j}}),null),c})(),e.createComponent(s.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var v=Ue();return e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{$(c(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),v})()}),e.createComponent(s.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Or();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:o,onSubmit:()=>{R()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{R()},children:"Submit"}),null),c}}),(()=>{var c=Ue();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{Lt(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var v=L(),h=q()||l()?.phase==="error"?"alert":void 0;return v!==c.e&&e.setAttribute(f,"data-tone",c.e=v),h!==c.t&&e.setAttribute(f,"role",c.t=h),c},{e:void 0,t:void 0}),f}})}function wr(t,n){k(o=>{const[a,i]=s.createSignal(!1),[d,u]=s.createSignal(!1),[m,l]=s.createSignal(null),q=async()=>{if(!d()){l(null),u(!0);try{const C=await g().removeProfile({profileId:t.id,deleteConfigDir:a()},O(n));ee(C.profiles),Ze(C.profiles),qt(C.removedId),await et(n),r.screen.current()?.composer.model()?.providerID===C.removedId&&C.profiles.length>0&&await ft(C.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:C.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(C){l(U(C))}finally{u(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var C=it();return e.insert(C,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(C,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{q()},children:"Remove profile"}),null),C})()},get children(){var C=Wr(),$=C.firstChild,R=$.nextSibling;return e.insert($,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(R,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return a()},onChange:i,get disabled(){return d()}})),e.insert(C,e.createComponent(s.Show,{get when(){return a()},get children(){var L=Ur(),f=L.firstChild,c=f.nextSibling,v=c.firstChild,h=v.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(h,()=>t.configDir),L}}),null),e.insert(C,e.createComponent(s.Show,{get when(){return m()},children:L=>(()=>{var f=ar(),c=f.firstChild,v=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(v,L),f})()}),null),C}})})}function vt(t){const o=re()?.directory;be(o),k(a=>{const i=t?.trim()??"",[d,u]=s.createSignal(i),[m,l]=s.createSignal(i?dr(i):""),[q,C]=s.createSignal(!1),[$,R]=s.createSignal(""),[L,f]=s.createSignal(!0),[c,v]=s.createSignal(!0),[h,z]=s.createSignal(!1),[j,F]=s.createSignal(null),[N,we]=s.createSignal(null),[E,ne]=s.createSignal(!1),Ce=s.createMemo(()=>{const _=new Set,y=new Set((A()??[]).map(S=>S.id)),x=o?{directory:o}:r.sessions.current()?.location;for(const S of mt()){const Q=S.data.location.provider.list(x)??[];for(const X of Q)y.has(X.id)||_.add(X.id)}return _}),oe=s.createMemo(()=>{const _=m().trim(),y=d().trim().length>0;return!_&&!y&&!q()?null:ur(_,A()??[],Ce())}),$e=s.createMemo(()=>{const _=$().trim();return _||pr(m(),A()??[],r.desktop?.os)}),se=()=>!h()&&d().trim().length>0&&ur(m(),A()??[],Ce())===null;s.createEffect(()=>{if(!E())return;const _=N();if(!_)return;const y=J(_.id)[0]();y&&!y.active&&y.phase==="authenticated"&&(ne(!1),a.close())});const Ie=_=>{u(_),F(null),q()||l(dr(_))},Se=_=>{C(!0),l(_.toLowerCase()),F(null)},De=async()=>{if(r.desktop)try{const y=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];y&&(R(y),F(null))}catch(_){F(U(_))}},le=async()=>{if(!se())return;const _=d().trim(),y=m().trim(),x=$().trim();F(null),z(!0);try{const S=await g().addProfile({name:_,id:y,...x?{configDir:x}:{}},O(o));ee(S.profiles),Ze(S.profiles),Ee(S.profile.id,S.auth),await et(o),c()&&await ft(S.profile.id,o),r.toast.show({title:`Added ${S.profile.name}`,description:S.profile.configDir,variant:"success"}),L()&&S.auth.status!=="authenticated"?(we(S.profile),ne(!0),je(S.profile.id,o)):a.close()}catch(S){F(U(S))}finally{z(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!N())()?`Sign in to ${N().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!N())()?`Profile "${N().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!N()},get fallback(){return(()=>{var _=it();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const y=N()?.id;return y&&J(y)[0]()?.active?"Skip for now":"Done"})()}})),_})()},get children(){var _=it();return e.insert(_,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return h()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(_,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return h()},get disabled(){return!se()},onClick:()=>{le()},children:"Add profile"}),null),_}})},get children(){var _=or();return e.insert(_,e.createComponent(s.Show,{get when(){return N()},get fallback(){return[(()=>{var y=Hr();return y.firstChild,e.insert(y,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:Ie,onSubmit:()=>{le()},get disabled(){return h()},autofocus:!0}),null),y})(),(()=>{var y=Qr();return y.firstChild,e.insert(y,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return m()},onInput:Se,onSubmit:()=>{le()},get disabled(){return h()},get invalid(){return!!oe()}}),null),e.insert(y,e.createComponent(s.Show,{get when(){return oe()},get fallback(){return Kr()},children:x=>(()=>{var S=Jr();return e.insert(S,x),S})()}),null),y})(),(()=>{var y=Vr(),x=y.firstChild,S=x.nextSibling,Q=S.firstChild,X=S.nextSibling,yt=X.firstChild,wt=yt.nextSibling;return e.insert(Q,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return pr(m(),A()??[],r.desktop?.os)},get value(){return $()},onInput:Ct=>{R(Ct),F(null)},get disabled(){return h()}})),e.insert(S,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return h()},onClick:()=>{De()},children:"Browse"})}}),null),e.insert(wt,$e),y})(),(()=>{var y=Gr();return e.insert(y,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return L()},onChange:f,get disabled(){return h()}}),null),e.insert(y,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:v,get disabled(){return h()}}),null),y})(),e.createComponent(s.Show,{get when(){return j()},children:y=>(()=>{var x=ar(),S=x.firstChild,Q=S.nextSibling;return e.insert(S,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(Q,y),x})()})]},children:y=>[(()=>{var x=Yr(),S=x.firstChild,Q=S.firstChild,X=Q.nextSibling;return e.insert(Q,()=>y().name),e.insert(X,()=>y().id),x})(),(()=>{var x=Xr();return e.insert(x,()=>y().configDir),x})(),e.createComponent(ht,{get profileId(){return y().id},directory:o,showWhenHealthy:!0})]})),_}})})}function Rt(){const n=re()?.directory;k(o=>{const[a,i]=s.createSignal(!1),[d,u]=s.createSignal(null),m=async $=>{i(!0);try{await be(n,!0),await Pe(void 0,n,$)}finally{i(!1)}};queueMicrotask(()=>{m(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,q=async $=>{if(!d()){u($);try{await ft($,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{u(null)}}},C=async $=>{if(r.desktop)try{await r.desktop.reveal($)||r.toast.show({title:"Profile folder does not exist on disk yet",description:$,variant:"default"})}catch(R){r.toast.show({title:"Could not reveal folder",description:U(R),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var $=it();return e.insert($,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{m(!0)},children:"Refresh"}),null),e.insert($,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),vt()},children:"Add profile"}),null),e.insert($,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),$})()},get children(){var $=or();return e.insert($,e.createComponent(s.Show,{get when(){return A()!==void 0},get fallback(){return(()=>{var R=en(),L=R.firstChild;return e.insert(R,e.createComponent(r.ui.Loader,{size:"small"}),L),R})()},get children(){return e.createComponent(s.Show,{get when(){return(A()??[]).length>0},get fallback(){return tn()},get children(){var R=Zr();return e.insert(R,e.createComponent(s.For,{get each(){return(A()??[]).map(L=>L.id)},children:L=>{const f=()=>gt(L),c=()=>Le(L)[0]()??f()?.auth,v=()=>J(L)[0](),h=()=>Pn(c()?.status),z=()=>In(f()?.source),j=()=>l()===L,F=()=>f()?.source==="config",N=()=>F()||f()?.removable===!1,we=()=>{const E=v();return E?E.active||E.phase==="tty_required"||E.phase==="error"||E.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:E=>(()=>{var ne=rn(),Ce=ne.firstChild,oe=Ce.firstChild,$e=oe.firstChild,se=$e.firstChild,Ie=se.nextSibling,Se=Ie.nextSibling,De=Se.nextSibling,le=$e.nextSibling,_=le.firstChild,y=oe.nextSibling;return e.insert(se,()=>E().name),e.insert(Ie,()=>E().id),e.insert(Se,()=>h().label),e.insert($e,e.createComponent(s.Show,{get when(){return z()},children:x=>(()=>{var S=lr();return e.insert(S,x),S})()}),De),e.insert(De,()=>mr(E().autoCompactWindow)),e.insert(oe,e.createComponent(s.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var x=sr();return e.insert(x,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),x}}),le),e.insert(_,()=>E().configDir),e.insert(le,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${E().name}`},size:"small",variant:"ghost-muted",onClick:()=>{C(E().configDir)}})}})}}),null),e.insert(y,e.createComponent(r.ui.Button,{size:"small",get variant(){return j()?"neutral":"contrast"},get icon(){return j()?"check-small":void 0},get busy(){return d()===E().id},get disabled(){return j()||!r.screen.current()},onClick:()=>{q(E().id)},get children(){return j()?"In use":"Use"}}),null),e.insert(y,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!v()?.active},onClick:()=>{je(E().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(y,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return N()},onClick:()=>wr(E(),n),children:"Remove"}),null),e.insert(ne,e.createComponent(s.Show,{get when(){return N()},get children(){var x=sr();return e.insert(x,()=>F()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),x}}),null),e.insert(ne,e.createComponent(s.Show,{get when(){return we()},get children(){return e.createComponent(ht,{get profileId(){return E().id},directory:n})}}),null),e.effect(x=>{var S=j()?"true":"false",Q=h().tone,X=E().configDir;return S!==x.e&&e.setAttribute(ne,"data-active",x.e=S),Q!==x.t&&e.setAttribute(Se,"data-tone",x.t=Q),X!==x.a&&e.setAttribute(_,"title",x.a=X),x},{e:void 0,t:void 0,a:void 0}),ne})()})}})),R}})}})),$}})})}function Cr(t){const n=s.createUniqueId(),[o,a]=s.createSignal(null),[i,d]=s.createSignal(null),[u,m]=s.createSignal(null),[l,q]=s.createSignal(!1),[C,$]=s.createSignal(null),[R,L]=s.createSignal(Date.now());let f=s.untrack(()=>{const p=t.screen.composer.model()?.providerID;return tt(p)?p:""});const c=()=>{const p=t.screen.composer.model()?.providerID;return tt(p)?(f=p,p):f},v=()=>t.session.id,h=()=>t.session.directory,z=()=>{const p=c();return p?ct(v(),p)[0]():void 0},j=()=>{const p=c();return p?ut(p)[0]():void 0},F=()=>{const p=c();return p?At(p)[0]():!1},N=()=>{const p=c();return p?Le(p)[0]():void 0},we=()=>{const p=c();return p?J(p)[0]():void 0};s.createEffect(()=>{const p=v(),M=c(),T=h();M&&s.untrack(()=>{be(T),rt(p,M,T,!0),Pe(M,T,!1),Re(M,T,!1).then(()=>{r.signal.aborted||L(Date.now())})})});const E=()=>z()?.mode??"auto",ne=()=>Dt.find(p=>p.id===E())??Dt[1],Ce=()=>{const p=c();return p?gt(p):void 0},oe=()=>{const p=c();return p?Y(p,z()):"Claude"},$e=()=>mr(z()?.autoCompactWindow??Ce()?.autoCompactWindow),se=()=>{const p=N()?.status;return p==="unauthenticated"||p==="expired"},Ie=()=>{const p=z();return p?.busy?"busy":we()?.active||se()?"warning":p?.lastError?"error":p?.connected?"connected":"idle"},Se=()=>{const p=z();return p?.busy?"Running":we()?.active?"Signing in":se()?"Sign in required":p?.lastError?"Error":p?.connected?"Connected":"Standby"},De=()=>{const p=Ce()?.configDir,M=N()?.accountEmail;return`${oe()} — ${Se()}${M?` · ${M}`:""}${p?` (${p})`:""}`},le=()=>C()??z()?.lastError??null,_=()=>se()||we()?.active?null:kn(j()?.credentialExpiresAt??N()?.credentialExpiresAt,R()),y=async p=>{const M=c();if(!M||o()!==null||E()===p)return;const T=v(),ie=h();$(null),a(p);const ce=te(T,M),G=ve(ce);try{const V=await g().setMode({sessionID:T,profileId:M,mode:p},O(ie));ye(T,M,V,G)}catch(V){$(U(V))}finally{a(null)}},x=()=>z()?.chrome??!1,S=()=>z()?.codeModeEnabled??!0,Q=()=>z()?.relayedToolCount??0,X=async p=>{const M=c();if(!M||u()!==null||S()===p)return;const T=v(),ie=h();$(null),m(p);const ce=te(T,M),G=ve(ce);try{const V=await g().setCodeMode({sessionID:T,profileId:M,enabled:p},O(ie));ye(T,M,V,G)}catch(V){$(U(V))}finally{m(null)}},yt=async p=>{const M=c();if(!M||i()!==null||x()===p)return;const T=v(),ie=h();$(null),d(p);const ce=te(T,M),G=ve(ce);try{const V=await g().setChrome({sessionID:T,profileId:M,enabled:p},O(ie));ye(T,M,V,G)}catch(V){$(U(V))}finally{d(null)}},wt=async()=>{const p=c();if(!p||l())return;const M=v(),T=h();$(null),q(!0);const ie=te(M,p),ce=ve(ie);try{const G=await g().resetSession({sessionID:M,profileId:p},O(T));ye(M,p,G,ce),r.toast.show({title:`${Y(p,G)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(G){$(U(G))}finally{q(!1)}},Ct=()=>{const p=c();!p||F()||Re(p,h(),!0).then(()=>{r.signal.aborted||L(Date.now())})},jt=`${n}-mode`,Tt=`${n}-mode-hint`,Bt=`${n}-codemode`,Ot=`${n}-codemode-hint`,Ft=`${n}-chrome`,Nt=`${n}-chrome-hint`;return(()=>{var p=nn(),M=p.firstChild,T=M.firstChild,ie=T.firstChild,ce=ie.nextSibling,G=T.nextSibling,V=G.firstChild,Be=M.nextSibling,Ut=Be.firstChild,Sr=Ut.firstChild,$t=Ut.nextSibling,Wt=$t.nextSibling,Ht=Be.nextSibling,Qt=Ht.firstChild,xr=Qt.firstChild,St=Qt.nextSibling,Vt=St.nextSibling,Gt=Ht.nextSibling,Kt=Gt.firstChild,kr=Kt.firstChild,xt=Kt.nextSibling,Jt=xt.nextSibling,Yt=Gt.nextSibling,Xt=Yt.firstChild,_r=Xt.firstChild,nt=_r.nextSibling,Pr=nt.firstChild,Ir=Xt.nextSibling,Zt=Yt.nextSibling,kt=Zt.firstChild;return e.insert(ce,oe),e.insert(G,e.createComponent(s.Show,{get when(){return N()?.subscriptionType},children:w=>(()=>{var I=lr();return e.insert(I,w),I})()}),V),e.insert(V,$e),e.insert(p,e.createComponent(s.Show,{get when(){return c()},children:w=>e.createComponent(ht,{get profileId(){return w()},get directory(){return h()}})}),Be),e.insert(p,e.createComponent(s.Show,{get when(){return le()},children:w=>(()=>{var I=an(),B=I.firstChild,P=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(P,w),e.effect(()=>e.setAttribute(I,"title",w())),I})()}),Be),e.insert(p,e.createComponent(s.Show,{get when(){return _()},children:w=>(()=>{var I=on(),B=I.firstChild,P=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(P,w),e.effect(()=>e.setAttribute(I,"title",w())),I})()}),Be),e.setAttribute(Sr,"id",jt),e.setAttribute($t,"aria-labelledby",jt),e.insert($t,e.createComponent(s.For,{each:Dt,children:w=>{const I=()=>E()===w.id,B=()=>o()===w.id;return(()=>{var P=It(),ue=P.firstChild;return P.$$click=()=>{y(w.id)},e.setAttribute(P,"aria-describedby",Tt),e.insert(ue,()=>w.label),e.insert(P,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return I()},get children(){var D=Pt();return e.insert(D,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),D}})}}),null),e.effect(D=>{var K=I(),Z=o()!==null;return K!==D.e&&e.setAttribute(P,"aria-pressed",D.e=K),Z!==D.t&&(P.disabled=D.t=Z),D},{e:void 0,t:void 0}),P})()}})),e.setAttribute(Wt,"id",Tt),e.insert(Wt,()=>ne().detail),e.setAttribute(xr,"id",Bt),e.setAttribute(St,"aria-labelledby",Bt),e.insert(St,e.createComponent(s.For,{each:hn,children:w=>{const I=()=>S()===w.enabled,B=()=>u()===w.enabled;return(()=>{var P=It(),ue=P.firstChild;return P.$$click=()=>{X(w.enabled)},e.setAttribute(P,"aria-describedby",Ot),e.insert(ue,(()=>{var D=e.memo(()=>!!(w.enabled&&Q()>0));return()=>D()?`${w.label} (${Q()})`:w.label})()),e.insert(P,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return I()},get children(){var D=Pt();return e.insert(D,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),D}})}}),null),e.effect(D=>{var K=I(),Z=u()!==null;return K!==D.e&&e.setAttribute(P,"aria-pressed",D.e=K),Z!==D.t&&(P.disabled=D.t=Z),D},{e:void 0,t:void 0}),P})()}})),e.setAttribute(Vt,"id",Ot),e.insert(Vt,()=>S()?"Claude also gets OpenCode's tools: real OpenCode subagents on any model, questions to you, and Code Mode. Switching mid-thread costs one partial cache rebuild.":"Claude uses only Claude Code's own tools. Switching mid-thread costs one partial cache rebuild."),e.setAttribute(kr,"id",Ft),e.setAttribute(xt,"aria-labelledby",Ft),e.insert(xt,e.createComponent(s.For,{each:vn,children:w=>{const I=()=>x()===w.enabled,B=()=>i()===w.enabled;return(()=>{var P=It(),ue=P.firstChild;return P.$$click=()=>{yt(w.enabled)},e.setAttribute(P,"aria-describedby",Nt),e.insert(ue,()=>w.label),e.insert(P,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return I()},get children(){var D=Pt();return e.insert(D,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),D}})}}),null),e.effect(D=>{var K=I(),Z=i()!==null;return K!==D.e&&e.setAttribute(P,"aria-pressed",D.e=K),Z!==D.t&&(P.disabled=D.t=Z),D},{e:void 0,t:void 0}),P})()}})),e.setAttribute(Jt,"id",Nt),e.insert(Jt,()=>x()?"Claude can drive your browser via the Claude in Chrome extension. Switching mid-thread costs one partial cache rebuild.":"Uses your Claude settings. Turn on to let Claude drive your browser; best at the start of a thread (switching mid-thread costs one partial cache rebuild)."),nt.$$click=Ct,e.insert(nt,e.createComponent(s.Show,{get when(){return F()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),Pr),e.insert(Ir,e.createComponent(s.Show,{get when(){return j()},get fallback(){return(()=>{var w=cr();return e.insert(w,()=>F()?"Loading quota...":"Click Refresh to load quota."),w})()},children:w=>e.createComponent(s.Show,{get when(){return e.memo(()=>!w().error)()&&w().buckets.length>0},get fallback(){return(()=>{var I=cr();return e.insert(I,()=>w().error??"No quota data available."),I})()},get children(){return[e.createComponent(s.For,{get each(){return w().buckets},children:I=>{const B=Math.max(0,Math.min(100,Math.round(I.usedPercent))),P=xn(B),ue=at(I.resetLabel);return(()=>{var D=cn(),K=D.firstChild,Z=K.firstChild,er=Z.firstChild,Dr=K.nextSibling,tr=Dr.firstChild;return e.insert(Z,()=>I.label,er),e.insert(er,`${B}% used`),e.insert(K,e.createComponent(s.Show,{when:ue,get children(){var rr=ln();return e.insert(rr,ue),rr}}),null),e.setAttribute(tr,"data-tone",P),e.setStyleProperty(tr,"width",`${B}%`),D})()}}),e.createComponent(s.Show,{get when(){return w().activity.length>0},get children(){var I=sn();return e.insert(I,e.createComponent(s.For,{get each(){return w().activity},children:B=>(()=>{var P=dn();return e.insert(P,()=>hr(B)),P})()})),I}})]}})})),e.insert(Zt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return l()},class:"clm-action-btn",onClick:()=>{wt()},children:"Reset session"}),kt),e.insert(kt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),vt()},children:"Add profile"}),null),e.insert(kt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),Rt()},children:"Manage"}),null),e.effect(w=>{var I=De(),B=Ie(),P=F();return I!==w.e&&e.setAttribute(M,"title",w.e=I),B!==w.t&&e.setAttribute(ie,"data-state",w.t=B),P!==w.a&&(nt.disabled=w.a=P),w},{e:void 0,t:void 0,a:void 0}),p})()}const $r=t=>{const[n]=s.untrack(()=>dt(t)),[o]=s.untrack(()=>ut(t)),a=n(),i=o(),d=!!(a&&a.windows.length>0);if(i&&!i.error&&i.buckets.length>0&&(!d||i.fetchedAt>=a.at))return{percent:Math.max(...i.buckets.map(u=>u.usedPercent)),lines:i.buckets.map(u=>{const m=at(u.resetLabel);return`${u.label}: ${Math.round(u.usedPercent)}% used${m?`, ${m}`:""}`})};if(a&&a.windows.length>0)return{percent:Math.max(...a.windows.map(u=>u.usedPercent)),lines:a.windows.map(u=>{const m=Sn[u.name]??u.name.replace(/_/g," "),l=u.resetLabel?at(u.resetLabel):"";return`${m}: ${u.usedPercent}% used${l?`, ${l}`:""}`})}};r.add(pe.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!tt(n))return;const o=t.session.id,a=t.session.directory,[i]=s.untrack(()=>ct(o,n)),[d]=s.untrack(()=>Le(n)),[u]=s.untrack(()=>J(n));vr(o,n,a);const m=i(),l=d(),q=u(),C=m?.mode??"auto",$=Y(n,m),R=l?.status==="unauthenticated"||l?.status==="expired",L=fn[C];let f,c="Standby";m?.busy?(f="success",c="Running"):q?.active?(f="warning",c="Signing in..."):R?(f="warning",c="Sign in required"):m?.lastError?(f="danger",c="Error"):m?.connected&&(f="success",c="Connected");const v=`${$} — ${c}`,h=$r(n);if(!h)return{icon:"brain",label:L,title:v,tone:f};const z=Math.min(100,Math.max(0,Math.round(h.percent/Qe)*Qe)),j=h.percent>=90?"danger":h.percent>=75?"warning":void 0;return{icon:r.icons[`quota${z}`]??"brain",label:h.percent>=75?`${Math.round(h.percent)}% · ${L}`:L,title:`${v}
${h.lines.join(`
`)}`,tone:j??f}},menu:t=>Cr(t)});const bt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(tt(n))return n;const o=await be(t)??A()??[];if(o.length!==0)return o.length===1?o[0].id:s.runWithOwner(b,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return r.add(pe.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";vt(n||void 0)}})),r.add(pe.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{Rt()}})),r.add(pe.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=re();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await bt(t.directory);if(!n)return;const o=te(t.sessionID,n),a=ve(o);try{const i=await g().resetSession({sessionID:t.sessionID,profileId:n},O(t.directory));ye(t.sessionID,n,i,a),r.toast.show({title:`${Y(n,i)} session reset`,variant:"success"})}catch(i){r.toast.show({title:"Failed to reset Claude session",description:U(i),variant:"error"})}}})),r.add(pe.Command,()=>({id:"chrome",title:"Claude Multiuser: Toggle Claude in Chrome",section:"session",slash:{name:"claude-chrome"},run:async()=>{const t=re();if(!t){r.toast.show({title:"No active session",variant:"default"});return}const n=await bt(t.directory);if(!n)return;const o=te(t.sessionID,n);try{const a=await g().getState({sessionID:t.sessionID,profileId:n},O(t.directory)),i=ve(o),d=await g().setChrome({sessionID:t.sessionID,profileId:n,enabled:!a.chrome},O(t.directory));ye(t.sessionID,n,d,i),r.toast.show({title:`Claude in Chrome ${d.chrome?"on":"off"}`,description:d.chrome?"Make sure the Claude in Chrome extension is installed and connected.":void 0,variant:"success"})}catch(a){r.toast.show({title:"Failed to toggle Claude in Chrome",description:U(a),variant:"error"})}}})),r.add(pe.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=re(),n=await bt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=Y(n,void 0),a=r.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const i=await Re(n,t?.directory,!0);if(!i||r.signal.aborted)return;r.toast.show({title:i.error?`${o} quota error`:`${o} Quota & Resets`,description:_n(i),variant:i.error?"error":"default",duration:1e4})}catch(i){r.toast.show({title:`${o} quota error`,description:U(i),variant:"error"})}finally{a.dismiss()}}})),()=>{for(const t of Et)try{t()}catch{}for(const t of de.values())try{t.dismiss()}catch{}de.clear(),he.clear(),xe.clear(),ke.clear(),Ae.clear(),qe.clear(),Ve.clear(),Ge.clear(),Ke.clear(),ge.clear(),ot.clear(),ae.clear(),Ye.clear(),lt.clear(),ze.clear(),_e.clear(),fe.clear(),Xe.clear()}}});e.delegateEvents(["click"]);exports.default=An;
