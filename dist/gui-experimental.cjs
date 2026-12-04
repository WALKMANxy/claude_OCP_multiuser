"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),ce=require("@opencode/plugin/gui"),br=require("@opencode/plugin/rpc"),W={anyOf:[{type:"string"},{type:"null"}]},nr={anyOf:[{type:"number"},{type:"null"}]},Wt={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:nr,resetLabel:W},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},ir={type:"string",enum:["auto","accept-edits","default","plan"]},yr={type:"string",enum:["default","discovered","config","custom"]},wr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},We={type:"object",properties:{status:wr,accountEmail:W,subscriptionType:W,credentialExpiresAt:W,checkedAt:nr,message:W},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Oe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:yr,removable:{type:"boolean"},auth:We},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Cr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},$r={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},Sr={type:"object",properties:{profileId:{type:"string"},status:$r,auth:We,authUrl:W,commandHint:W,message:W},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Ht={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},at={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:ir,chrome:{type:"boolean"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:W,autoCompactWindow:{type:"number"},lastError:W},required:["sessionID","profileId","profileName","mode","chrome","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},xr={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},kr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},_r={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:xr},activity:{type:"array",items:kr},credentialExpiresAt:W,error:W},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Pr=br.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Oe}},required:["profiles"],additionalProperties:!1}},getState:{input:Ht,output:at},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:ir},required:["sessionID","profileId","mode"],additionalProperties:!1},output:at},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:at},resetSession:{input:Ht,output:at},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:_r},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[Wt,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Oe,profiles:{type:"array",items:Oe},auth:We},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Oe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:Sr},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Oe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Cr,authUrl:W,commandHint:W,message:W},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:Wt},required:["profileId"],additionalProperties:!1}}}});var xt=e.template("<p class=clm-auth-sub>"),Fe=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Ir=e.template("<div class=clm-code-row>"),Ne=e.template("<div class=clm-auth-actions>"),Dr=e.template("<div class=clm-auth-box>"),Ar=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),Mr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),qr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),ot=e.template("<div class=clm-dlg-footer>"),Qt=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Vt=e.template("<div class=clm-dlg>"),zr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Lr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Er=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Rr=e.template("<div class=clm-switch-group>"),jr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),Br=e.template("<p class=clm-field-error>"),Tr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Or=e.template('<p class="clm-field-hint clm-mono">'),Fr=e.template("<div class=clm-profile-list>"),Nr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),Ur=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),Gt=e.template("<p class=clm-field-hint>"),Wr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),Kt=e.template("<span class=clm-chip>"),Hr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Claude in Chrome</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Qr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Vr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Jt=e.template("<span class=clm-check-icon aria-hidden=true>"),Yt=e.template("<button type=button class=clm-seg-btn><span>"),Xt=e.template("<p class=clm-hint>"),Gr=e.template("<div class=clm-usage-footer>"),Kr=e.template("<span class=clm-usage-reset>"),Jr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Yr=e.template("<span>");const Ue=1e4,Xr=4e5,Zr=10080*60*1e3,en=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,tn=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),rn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},kt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],nn=[{enabled:!1,label:"Off"},{enabled:!0,label:"On"}];function U(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const v=r.message;if(typeof v=="string"&&v.trim().length>0)return v}try{const v=JSON.stringify(r);return v===void 0?String(r):v}catch{return String(r)}}function an(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function on(r){const v=/^claude(\d+)$/.exec(r);return v?`Claude ${v[1]}`:r==="claude"?"Claude":r}function Zt(r){const S=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if(S.length===0)return"";let m;return S[0]==="claude"?S.length===1?m="claude":S.length===2&&/^\d+$/.test(S[1])?m=`claude${S[1]}`:m=S.join("-"):S[0].startsWith("claude")?m=S.join("-"):m=`claude-${S.join("-")}`,m.slice(0,48).replace(/-+$/,"")}function er(r,v,S){const m=r.trim();return m?m==="claude"||m==="claude-agent"?`ID "${m}" is reserved so the built-in Claude Agent remains untouched.`:v.some(A=>A.id===m)?`A Claude profile with ID "${m}" already exists.`:tn.has(m)||S.has(m)?`ID "${m}" conflicts with a built-in OpenCode provider.`:m.length<2||m.length>48?"Profile ID must be between 2 and 48 characters.":en.test(m)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function tr(r,v,S){const m=r.trim()||"claude-custom",A=m.startsWith("claude")?`.${m}`:`.claude-${m}`;for(const X of v){const H=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(H&&H[1])return`${H[1]}${H[2]}${A}`}return S==="windows"?`~\\${A}`:`~/${A}`}function rr(r){const v=typeof r=="number"&&Number.isFinite(r)&&r>0?r:Xr;return v>=1e3?`${Math.round(v/1e3)}k`:String(v)}function sn(r){const v=r.trim().replace(/^resets\s+/i,"");if(!v)return"";let S="";try{S=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if(S){const m=` (${S})`;if(v.toLowerCase().endsWith(m.toLowerCase()))return v.slice(0,-m.length).trim()}return v}function st(r){const v=sn(r);return v?`resets ${v}`:""}const He=5;function ln(r){const v='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(r<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}</svg>`;if(r>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const S=2.375,m=2*Math.PI*S,A=(r/100*m).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}<circle cx="8" cy="8" r="${S}" fill="none" stroke="currentColor" stroke-width="${2*S}" stroke-dasharray="${A} ${m.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const cn=Object.fromEntries(Array.from({length:100/He+1},(r,v)=>[`quota${v*He}`,ln(v*He)])),dn={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function un(r){return r<=15?"low":r<=40?"warn":"ok"}function ar(r){const v=r.requests.toLocaleString("en-US"),S=r.sessions.toLocaleString("en-US"),m=r.sessions===1?"session":"sessions";return`${r.window}: ${v} req · ${S} ${m}`}function pn(r,v){if(!r)return null;const S=Date.parse(r);if(!Number.isFinite(S))return null;const m=S-v;if(m>Zr)return null;if(m<=0)return"Claude credentials expired. Sign in again to continue.";const A=Math.max(1,Math.ceil(m/6e4)),X=Math.floor(A/1440),H=Math.ceil(A/60),de=X>=1?`${X} ${X===1?"day":"days"}`:H>=1?`${H} ${H===1?"hour":"hours"}`:`${A}m`,De=new Date(S).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${de} (${De}).`}function gn(r){if(r.error)return r.error;const v=r.buckets.map(S=>{const m=Math.max(0,Math.min(100,Math.round(S.remainingPercent))),A=st(S.resetLabel);return`${S.label}: ${m}% left${A?` · ${A}`:""}`});return r.activity.length>0&&v.push(r.activity.map(ar).join(" · ")),v.length>0?v.join(`
`):"No quota data available."}function mn(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function fn(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function hn(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function _t(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const vn=`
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
`,bn=ce.Plugin.define({icons:cn,setup(r){r.add(ce.Style,vn);const v=s.getOwner(),S=(t,n)=>s.runWithOwner(v,()=>r.dialogs.open(t,n)),m=()=>r.client.rpc(Pr),[A,X]=s.createSignal(void 0);let H=null,de=0,De=0;const ye=new Map,we=new Set,Ae=new Set,Me=new Map,Qe=new Map,Ve=new Map,Ge=new Map,ue=new Map,lt=new Map,ct=new Map,Ke=new Set,re=new Map,Je=new Map,dt=new Map,qe=new Set,Ce=new Set,pe=new Map,Ye=new Map,ge=new Map,oe=new Map,ne=(t,n)=>`${t}\0${n}`,$e=t=>{const n=(Qe.get(t)??0)+1;return Qe.set(t,n),n},ut=(t,n)=>{const o=ne(t,n);let a=ye.get(o);return a||(a=s.createSignal(void 0),ye.set(o,a)),a},pt=t=>{let n=ct.get(t);return n||(n=s.createSignal(void 0),ct.set(t,n)),n},gt=t=>{let n=ue.get(t);return n||(n=s.createSignal(void 0),ue.set(t,n)),n},Pt=t=>{let n=lt.get(t);return n||(n=s.createSignal(!1),lt.set(t,n)),n},ze=t=>{let n=Je.get(t);return n||(n=s.createSignal(void 0),Je.set(t,n)),n},mt=t=>{let n=dt.get(t);return n||(n=s.createSignal(!1),dt.set(t,n)),n},G=t=>{let n=Ye.get(t);return n||(n=s.createSignal(void 0),Ye.set(t,n)),n},Le=(t,n)=>{const[,o]=ze(t);qe.add(t),pe.delete(t),o(n)},Xe=t=>{for(const n of t)n.auth&&Le(n.id,n.auth)},It=t=>{qe.delete(t),pe.delete(t),Je.get(t)?.[1](void 0),Ye.get(t)?.[1](void 0),ue.get(t)?.[1](void 0),ct.get(t)?.[1](void 0),Ke.delete(t),oe.get(t)?.dismiss(),oe.delete(t);const n=`\0${t}`;for(const o of we)o.endsWith(n)&&we.delete(o);for(const o of ye.keys())o.endsWith(n)&&ye.get(o)?.[1](void 0)},T=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),Z=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},ft=()=>{const t=new Set,n=[],o=r.sessions.current()?.server;o&&(t.add(o.id),n.push(o));for(const a of r.servers.list()){if(t.has(a))continue;const i=r.servers.get(a);i?.builtin&&(t.add(a),n.push(i))}if(n.length===0)for(const a of r.servers.list()){const i=r.servers.get(a);if(i){n.push(i);break}}return n},Ze=async t=>{const n=ft(),o=r.sessions.current()?.location,a=[];t&&a.push({directory:t}),o&&o.directory!==t&&a.push(o),a.length===0&&a.push(void 0),await Promise.all(n.flatMap(i=>a.map(async d=>{try{i.data.location.provider.invalidate(d),i.data.location.model.invalidate(d),await Promise.all([i.data.location.provider.sync(d),i.data.location.model.sync(d)])}catch{}})))},me=(t,n=!1)=>{const o=s.untrack(A);if(!n&&o!==void 0)return Promise.resolve(o);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&H)return H;if(!n&&de>0&&Date.now()-de<Ue)return Promise.resolve(void 0);const a=++De,i=m().listProfiles({},T(t)).then(d=>r.signal.aborted||a!==De?s.untrack(A):(de=0,X(d.profiles),Xe(d.profiles),d.profiles)).catch(()=>{a===De&&(de=Date.now())}).finally(()=>{H===i&&(H=null)});return H=i,i},et=t=>{if(!t)return!1;const n=A();return n===void 0?an(t):n.some(o=>o.id===t)},ht=t=>A()?.find(n=>n.id===t),K=(t,n)=>{if(n?.profileName)return n.profileName;const o=ht(t);return o?.name?o.name:on(t)},Se=(t,n,o,a)=>{const i=ne(t,n);if(a!==void 0){const u=Ve.get(i)??0;if(a<u)return;Ve.set(i,a)}else Ve.set(i,Qe.get(i)??0);const[,d]=ut(t,n);we.add(i),Me.delete(i),d(o)},tt=(t,n,o,a=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const i=ne(t,n);if(!a){if(we.has(i)||Ae.has(i))return Promise.resolve();const g=Me.get(i);if(g!==void 0&&Date.now()-g<Ue)return Promise.resolve()}const d=$e(i);Ae.add(i);const u=m().getState({sessionID:t,profileId:n},T(o)).then(g=>{r.signal.aborted||Se(t,n,g,d)}).catch(()=>{Me.set(i,Date.now())}).finally(()=>{Ae.delete(i)});return Ge.set(i,u),u.finally(()=>{Ge.get(i)===u&&Ge.delete(i)}),u},xe=(t,n,o=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=t??"*";if(!o){if(t&&qe.has(t)||Ce.has(a))return Promise.resolve(void 0);const i=pe.get(a);if(i!==void 0&&Date.now()-i<Ue)return Promise.resolve(void 0)}return Ce.add(a),t&&mt(t)[1](!0),m().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},T(n)).then(i=>{if(!r.signal.aborted){pe.delete(a);for(const d of i.statuses)Le(d.profileId,d.auth);return i}}).catch(()=>{pe.set(a,Date.now())}).finally(()=>{Ce.delete(a),t&&mt(t)[1](!1)})},or=(t,n,o)=>{if(!t||!n)return;const a=ne(t,n),i=!we.has(a)&&!Ae.has(a)&&(()=>{const u=Me.get(a);return u===void 0||Date.now()-u>=Ue})(),d=!qe.has(n)&&!Ce.has(n)&&!Ce.has("*")&&(()=>{const u=pe.get(n);return u===void 0||Date.now()-u>=Ue})();Ke.has(n)||(Ke.add(n),queueMicrotask(()=>{m().getLiveQuota({profileId:n},T(o)).then(u=>{const[g,l]=pt(n);u.live&&u.live.windows.length>0&&(!g()||u.live.at>g().at)&&l(u.live)}).catch(()=>Ke.delete(n))})),!(!i&&!d)&&queueMicrotask(()=>{s.untrack(()=>{me(o),i&&tt(t,n,o,!1),d&&xe(n,o,!1)})})},Ee=(t,n,o=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const a=re.get(t);if(a&&!o)return a;const[,i]=gt(t),[,d]=Pt(t);d(!0);const u=m().getUsage({profileId:t,force:o},T(n)).then(g=>{if(!r.signal.aborted)return re.get(t)===u&&i(g),g}).catch(g=>{if(r.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return re.get(t)===u&&i(l),l}).finally(()=>{re.get(t)===u&&(re.delete(t),d(!1))});return re.set(t,u),u},Dt=async(t,n)=>{const o=Z(),a=n??o?.directory,i=[xe(t,a,!0),me(a,!0),Ee(t,a,!0)],d=new Set;o&&(d.add(o.sessionID),i.push(tt(o.sessionID,t,a,!0)));const u=`\0${t}`;for(const g of ye.keys()){if(!g.endsWith(u))continue;const l=g.slice(0,-u.length);!l||d.has(l)||(d.add(l),i.push(tt(l,t,a,!0)))}await Promise.all(i)},vt=async(t,n)=>{const o=r.screen.current();if(!o)return!1;const a=()=>{const i=o.composer.model(),d=r.sessions.current()?.server??ft()[0],u=n?{directory:n}:r.sessions.current()?.location,l=(d?.data.location.model.list(u)??[]).filter(w=>w.providerID===t),I=[];i?.modelID&&l.some(w=>(w.modelID??w.id)===i.modelID)&&I.push(i.modelID);for(const w of l){const P=w.modelID??w.id;P&&!I.includes(P)&&I.push(P)}for(const w of["claude-opus-5-5","claude-sonnet-5-5"])I.includes(w)||I.push(w);for(const w of I)if(o.composer.setModel({providerID:t,modelID:w}))return!0;return!1};return a()?!0:(await Ze(n),a())},At=async(t,n)=>{const[o,a]=G(t),i=s.untrack(o);i&&a({...i,cancelling:!0});try{await m().cancelLogin({profileId:t},T(n))}catch(d){r.toast.show({title:"Failed to cancel sign-in",description:U(d),variant:"error"})}finally{const d=s.untrack(o);d&&d.cancelling&&a({...d,cancelling:!1})}},sr=async(t,n,o)=>{const a=n.trim();if(!a)return!1;const[i,d]=G(t),u=s.untrack(i);u&&d({...u,submittingCode:!0});try{const g=await m().submitLoginCode({profileId:t,code:a},T(o));if(!g.submitted){const l=s.untrack(i);l&&d({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const l=s.untrack(i);return l&&d({...l,submittingCode:!1,message:U(g)}),!1}finally{const g=s.untrack(i);g&&g.submittingCode&&d({...g,submittingCode:!1})}},lr=t=>{const[n,o]=G(t),a=s.untrack(n);a&&!a.active&&o(void 0)},Re=(t,n,o)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=ge.get(t);if(a)return a;const i=K(t,void 0),[,d]=G(t);d({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),oe.get(t)?.dismiss();const u=r.toast.show({title:`Signing in to ${i}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{At(t,n)}}]});oe.set(t,u);const g=m().loginProfile({profileId:t},T(n)).then(async l=>{if(!r.signal.aborted){if(Le(l.profileId,l.auth),d({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Dt(l.profileId,n),r.signal.aborted)return l;r.toast.show({title:`${K(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?r.toast.show({title:`${K(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?r.toast.show({title:`${K(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:l.status==="timeout"?`${K(l.profileId,void 0)} sign-in timed out`:`${K(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(r.signal.aborted)return;const I=U(l);d({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:I,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${i} sign-in failed`,description:I,variant:"error"})}).finally(()=>{ge.get(t)===g&&ge.delete(t),oe.get(t)===u&&oe.delete(t),u.dismiss()});return ge.set(t,g),g},Mt=[],je=m().events;je?.on&&Mt.push(je.on("profilesChanged",t=>{const n=t?.data;n&&(de=0,X(n.profiles),Xe(n.profiles),n.reason==="removed"&&It(n.profileId),Ze(Z()?.directory))},{signal:r.signal}),je.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[o,a]=G(n.profileId),i=s.untrack(o),d=hn(n.phase),u=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?i?.authUrl??null:null);a({profileId:n.profileId,active:d,phase:n.phase,authUrl:u,commandHint:n.commandHint??(n.phase==="tty_required"?i?.commandHint??null:null),message:n.message,submittingCode:d?i?.submittingCode??!1:!1,cancelling:d?i?.cancelling??!1:!1}),n.phase==="authenticated"&&!ge.has(n.profileId)&&Dt(n.profileId,Z()?.directory)},{signal:r.signal}),je.on("authChanged",t=>{const n=t?.data;n&&(Le(n.profileId,n.auth),n.auth.status==="authenticated"&&!ge.has(n.profileId)&&ue.get(n.profileId)?.[0]()?.error&&Ee(n.profileId,Z()?.directory,!0))},{signal:r.signal}),je.on("usageChanged",t=>{const n=t?.data?.profileId,o=t?.data?.live;if(n&&o&&o.windows.length>0){const[a,i]=pt(n);(!a()||o.at>=a().at)&&i(o)}!n||!ue.has(n)||re.has(n)||m().getUsage({profileId:n,cachedOnly:!0},T(Z()?.directory)).then(a=>{if(r.signal.aborted||a.error||a.buckets.length===0||re.has(n))return;const i=ue.get(n);!i||a.fetchedAt<(i[0]()?.fetchedAt??0)||i[1](a)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{me()});function bt(t){const[n,o]=s.createSignal(""),[a,i]=s.createSignal(null);let d;s.onCleanup(()=>{d!==void 0&&clearTimeout(d)});const u=()=>ze(t.profileId)[0](),g=()=>mt(t.profileId)[0](),l=()=>G(t.profileId)[0](),I=()=>{const f=u()?.status;return f==="unauthenticated"||f==="expired"},w=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:I()||!!(t.showWhenHealthy&&u()?.status==="authenticated")},P=async(f,c)=>{try{await r.system.copy(f),i(c),d!==void 0&&clearTimeout(d),d=setTimeout(()=>{d=void 0,!r.signal.aborted&&a()===c&&i(null)},1800)}catch(h){r.toast.show({title:"Copy failed",description:U(h),variant:"error"})}},L=async()=>{const f=n().trim();if(!f)return;await sr(t.profileId,f,t.directory)&&o("")},x=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||I()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return w()},get children(){var f=Dr();return e.insert(f,e.createComponent(s.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return I()},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var c=Fe(),h=c.firstChild,y=h.nextSibling,R=y.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(R,(()=>{var z=e.memo(()=>!!u()?.accountEmail);return()=>z()?`Signed in as ${u().accountEmail}`:"Signed in to Claude"})()),c})()},get children(){return[(()=>{var c=Fe(),h=c.firstChild,y=h.nextSibling,R=y.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(R,()=>_t(l().phase)),e.insert(y,e.createComponent(s.Show,{get when(){return l()?.message},get children(){var z=xt();return e.insert(z,()=>l().message),z}}),null),c})(),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Try again"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>lr(t.profileId),children:"Dismiss"}),null),c})()]}})},get children(){return[(()=>{var c=Fe(),h=c.firstChild,y=h.nextSibling,R=y.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>u()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(y,e.createComponent(s.Show,{get when(){return l()?.message??u()?.message},children:z=>(()=>{var O=xt();return e.insert(O,z),O})()}),null),c})(),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),c})()]}})},get children(){return[(()=>{var c=Fe(),h=c.firstChild,y=h.nextSibling,R=y.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),c})(),e.createComponent(s.Show,{get when(){return l()?.commandHint},children:c=>(()=>{var h=Ar(),y=h.firstChild;return e.insert(y,c),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{P(c(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),h})()}),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Retry"}),null),c})()]}})},get children(){return[(()=>{var c=Fe(),h=c.firstChild,y=h.nextSibling,R=y.firstChild;return e.insert(h,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(R,()=>_t(l().phase)),e.insert(y,e.createComponent(s.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==_t(l().phase)},get children(){var z=xt();return e.insert(z,()=>l().message),z}}),null),c})(),e.createComponent(s.Show,{get when(){return l()?.authUrl},children:c=>(()=>{var h=Ne();return e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(c()),children:"Open link"}),null),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{P(c(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),h})()}),e.createComponent(s.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var c=Ir();return e.insert(c,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:o,onSubmit:()=>{L()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{L()},children:"Submit"}),null),c}}),(()=>{var c=Ne();return e.insert(c,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{At(t.profileId,t.directory)},children:"Cancel"})),c})()]}})),e.effect(c=>{var h=x(),y=I()||l()?.phase==="error"?"alert":void 0;return h!==c.e&&e.setAttribute(f,"data-tone",c.e=h),y!==c.t&&e.setAttribute(f,"role",c.t=y),c},{e:void 0,t:void 0}),f}})}function cr(t,n){S(o=>{const[a,i]=s.createSignal(!1),[d,u]=s.createSignal(!1),[g,l]=s.createSignal(null),I=async()=>{if(!d()){l(null),u(!0);try{const w=await m().removeProfile({profileId:t.id,deleteConfigDir:a()},T(n));X(w.profiles),Xe(w.profiles),It(w.removedId),await Ze(n),r.screen.current()?.composer.model()?.providerID===w.removedId&&w.profiles.length>0&&await vt(w.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:w.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(w){l(U(w))}finally{u(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var w=ot();return e.insert(w,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return d()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(w,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return d()},onClick:()=>{I()},children:"Remove profile"}),null),w})()},get children(){var w=qr(),P=w.firstChild,L=P.nextSibling;return e.insert(P,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(L,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return a()},onChange:i,get disabled(){return d()}})),e.insert(w,e.createComponent(s.Show,{get when(){return a()},get children(){var x=Mr(),f=x.firstChild,c=f.nextSibling,h=c.firstChild,y=h.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(y,()=>t.configDir),x}}),null),e.insert(w,e.createComponent(s.Show,{get when(){return g()},children:x=>(()=>{var f=Qt(),c=f.firstChild,h=c.nextSibling;return e.insert(c,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(h,x),f})()}),null),w}})})}function yt(t){const o=Z()?.directory;me(o),S(a=>{const i=t?.trim()??"",[d,u]=s.createSignal(i),[g,l]=s.createSignal(i?Zt(i):""),[I,w]=s.createSignal(!1),[P,L]=s.createSignal(""),[x,f]=s.createSignal(!0),[c,h]=s.createSignal(!0),[y,R]=s.createSignal(!1),[z,O]=s.createSignal(null),[N,Be]=s.createSignal(null),[E,J]=s.createSignal(!1),ke=s.createMemo(()=>{const C=new Set,b=new Set((A()??[]).map(k=>k.id)),_=o?{directory:o}:r.sessions.current()?.location;for(const k of ft()){const Q=k.data.location.provider.list(_)??[];for(const V of Q)b.has(V.id)||C.add(V.id)}return C}),ee=s.createMemo(()=>{const C=g().trim(),b=d().trim().length>0;return!C&&!b&&!I()?null:er(C,A()??[],ke())}),fe=s.createMemo(()=>{const C=P().trim();return C||tr(g(),A()??[],r.desktop?.os)}),he=()=>!y()&&d().trim().length>0&&er(g(),A()??[],ke())===null;s.createEffect(()=>{if(!E())return;const C=N();if(!C)return;const b=G(C.id)[0]();b&&!b.active&&b.phase==="authenticated"&&(J(!1),a.close())});const _e=C=>{u(C),O(null),I()||l(Zt(C))},ve=C=>{w(!0),l(C.toLowerCase()),O(null)},Pe=async()=>{if(r.desktop)try{const b=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];b&&(L(b),O(null))}catch(C){O(U(C))}},ie=async()=>{if(!he())return;const C=d().trim(),b=g().trim(),_=P().trim();O(null),R(!0);try{const k=await m().addProfile({name:C,id:b,..._?{configDir:_}:{}},T(o));X(k.profiles),Xe(k.profiles),Le(k.profile.id,k.auth),await Ze(o),c()&&await vt(k.profile.id,o),r.toast.show({title:`Added ${k.profile.name}`,description:k.profile.configDir,variant:"success"}),x()&&k.auth.status!=="authenticated"?(Be(k.profile),J(!0),Re(k.profile.id,o)):a.close()}catch(k){O(U(k))}finally{R(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!N())()?`Sign in to ${N().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!N())()?`Profile "${N().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!N()},get fallback(){return(()=>{var C=ot();return e.insert(C,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const b=N()?.id;return b&&G(b)[0]()?.active?"Skip for now":"Done"})()}})),C})()},get children(){var C=ot();return e.insert(C,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return y()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(C,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return y()},get disabled(){return!he()},onClick:()=>{ie()},children:"Add profile"}),null),C}})},get children(){var C=Vt();return e.insert(C,e.createComponent(s.Show,{get when(){return N()},get fallback(){return[(()=>{var b=zr();return b.firstChild,e.insert(b,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return d()},onInput:_e,onSubmit:()=>{ie()},get disabled(){return y()},autofocus:!0}),null),b})(),(()=>{var b=Lr();return b.firstChild,e.insert(b,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:ve,onSubmit:()=>{ie()},get disabled(){return y()},get invalid(){return!!ee()}}),null),e.insert(b,e.createComponent(s.Show,{get when(){return ee()},get fallback(){return jr()},children:_=>(()=>{var k=Br();return e.insert(k,_),k})()}),null),b})(),(()=>{var b=Er(),_=b.firstChild,k=_.nextSibling,Q=k.firstChild,V=k.nextSibling,rt=V.firstChild,nt=rt.nextSibling;return e.insert(Q,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return tr(g(),A()??[],r.desktop?.os)},get value(){return P()},onInput:p=>{L(p),O(null)},get disabled(){return y()}})),e.insert(k,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return y()},onClick:()=>{Pe()},children:"Browse"})}}),null),e.insert(nt,fe),b})(),(()=>{var b=Rr();return e.insert(b,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return x()},onChange:f,get disabled(){return y()}}),null),e.insert(b,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return c()},onChange:h,get disabled(){return y()}}),null),b})(),e.createComponent(s.Show,{get when(){return z()},children:b=>(()=>{var _=Qt(),k=_.firstChild,Q=k.nextSibling;return e.insert(k,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(Q,b),_})()})]},children:b=>[(()=>{var _=Tr(),k=_.firstChild,Q=k.firstChild,V=Q.nextSibling;return e.insert(Q,()=>b().name),e.insert(V,()=>b().id),_})(),(()=>{var _=Or();return e.insert(_,()=>b().configDir),_})(),e.createComponent(bt,{get profileId(){return b().id},directory:o,showWhenHealthy:!0})]})),C}})})}function qt(){const n=Z()?.directory;S(o=>{const[a,i]=s.createSignal(!1),[d,u]=s.createSignal(null),g=async P=>{i(!0);try{await me(n,!0),await xe(void 0,n,P)}finally{i(!1)}};queueMicrotask(()=>{g(!1)});const l=()=>r.screen.current()?.composer.model()?.providerID,I=async P=>{if(!d()){u(P);try{await vt(P,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{u(null)}}},w=async P=>{if(r.desktop)try{await r.desktop.reveal(P)||r.toast.show({title:"Profile folder does not exist on disk yet",description:P,variant:"default"})}catch(L){r.toast.show({title:"Could not reveal folder",description:U(L),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var P=ot();return e.insert(P,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(P,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),yt()},children:"Add profile"}),null),e.insert(P,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),P})()},get children(){var P=Vt();return e.insert(P,e.createComponent(s.Show,{get when(){return A()!==void 0},get fallback(){return(()=>{var L=Nr(),x=L.firstChild;return e.insert(L,e.createComponent(r.ui.Loader,{size:"small"}),x),L})()},get children(){return e.createComponent(s.Show,{get when(){return(A()??[]).length>0},get fallback(){return Ur()},get children(){var L=Fr();return e.insert(L,e.createComponent(s.For,{get each(){return(A()??[]).map(x=>x.id)},children:x=>{const f=()=>ht(x),c=()=>ze(x)[0]()??f()?.auth,h=()=>G(x)[0](),y=()=>mn(c()?.status),R=()=>fn(f()?.source),z=()=>l()===x,O=()=>f()?.source==="config",N=()=>O()||f()?.removable===!1,Be=()=>{const E=h();return E?E.active||E.phase==="tty_required"||E.phase==="error"||E.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:E=>(()=>{var J=Wr(),ke=J.firstChild,ee=ke.firstChild,fe=ee.firstChild,he=fe.firstChild,_e=he.nextSibling,ve=_e.nextSibling,Pe=ve.nextSibling,ie=fe.nextSibling,C=ie.firstChild,b=ee.nextSibling;return e.insert(he,()=>E().name),e.insert(_e,()=>E().id),e.insert(ve,()=>y().label),e.insert(fe,e.createComponent(s.Show,{get when(){return R()},children:_=>(()=>{var k=Kt();return e.insert(k,_),k})()}),Pe),e.insert(Pe,()=>rr(E().autoCompactWindow)),e.insert(ee,e.createComponent(s.Show,{get when(){return c()?.accountEmail||c()?.subscriptionType},get children(){var _=Gt();return e.insert(_,()=>[c()?.accountEmail,c()?.subscriptionType].filter(Boolean).join(" · ")),_}}),ie),e.insert(C,()=>E().configDir),e.insert(ie,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${E().name}`},size:"small",variant:"ghost-muted",onClick:()=>{w(E().configDir)}})}})}}),null),e.insert(b,e.createComponent(r.ui.Button,{size:"small",get variant(){return z()?"neutral":"contrast"},get icon(){return z()?"check-small":void 0},get busy(){return d()===E().id},get disabled(){return z()||!r.screen.current()},onClick:()=>{I(E().id)},get children(){return z()?"In use":"Use"}}),null),e.insert(b,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!h()?.active},onClick:()=>{Re(E().id,n)},get children(){return c()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(b,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return N()},onClick:()=>cr(E(),n),children:"Remove"}),null),e.insert(J,e.createComponent(s.Show,{get when(){return N()},get children(){var _=Gt();return e.insert(_,()=>O()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),_}}),null),e.insert(J,e.createComponent(s.Show,{get when(){return Be()},get children(){return e.createComponent(bt,{get profileId(){return E().id},directory:n})}}),null),e.effect(_=>{var k=z()?"true":"false",Q=y().tone,V=E().configDir;return k!==_.e&&e.setAttribute(J,"data-active",_.e=k),Q!==_.t&&e.setAttribute(ve,"data-tone",_.t=Q),V!==_.a&&e.setAttribute(C,"title",_.a=V),_},{e:void 0,t:void 0,a:void 0}),J})()})}})),L}})}})),P}})})}function dr(t){const n=s.createUniqueId(),[o,a]=s.createSignal(null),[i,d]=s.createSignal(null),[u,g]=s.createSignal(!1),[l,I]=s.createSignal(null),[w,P]=s.createSignal(Date.now());let L=s.untrack(()=>{const p=t.screen.composer.model()?.providerID;return et(p)?p:""});const x=()=>{const p=t.screen.composer.model()?.providerID;return et(p)?(L=p,p):L},f=()=>t.session.id,c=()=>t.session.directory,h=()=>{const p=x();return p?ut(f(),p)[0]():void 0},y=()=>{const p=x();return p?gt(p)[0]():void 0},R=()=>{const p=x();return p?Pt(p)[0]():!1},z=()=>{const p=x();return p?ze(p)[0]():void 0},O=()=>{const p=x();return p?G(p)[0]():void 0};s.createEffect(()=>{const p=f(),q=x(),F=c();q&&s.untrack(()=>{me(F),tt(p,q,F,!0),xe(q,F,!1),Ee(q,F,!1).then(()=>{r.signal.aborted||P(Date.now())})})});const N=()=>h()?.mode??"auto",Be=()=>kt.find(p=>p.id===N())??kt[1],E=()=>{const p=x();return p?ht(p):void 0},J=()=>{const p=x();return p?K(p,h()):"Claude"},ke=()=>rr(h()?.autoCompactWindow??E()?.autoCompactWindow),ee=()=>{const p=z()?.status;return p==="unauthenticated"||p==="expired"},fe=()=>{const p=h();return p?.busy?"busy":O()?.active||ee()?"warning":p?.lastError?"error":p?.connected?"connected":"idle"},he=()=>{const p=h();return p?.busy?"Running":O()?.active?"Signing in":ee()?"Sign in required":p?.lastError?"Error":p?.connected?"Connected":"Standby"},_e=()=>{const p=E()?.configDir,q=z()?.accountEmail;return`${J()} — ${he()}${q?` · ${q}`:""}${p?` (${p})`:""}`},ve=()=>l()??h()?.lastError??null,Pe=()=>ee()||O()?.active?null:pn(y()?.credentialExpiresAt??z()?.credentialExpiresAt,w()),ie=async p=>{const q=x();if(!q||o()!==null||N()===p)return;const F=f(),se=c();I(null),a(p);const be=ne(F,q),Y=$e(be);try{const te=await m().setMode({sessionID:F,profileId:q,mode:p},T(se));Se(F,q,te,Y)}catch(te){I(U(te))}finally{a(null)}},C=()=>h()?.chrome??!1,b=async p=>{const q=x();if(!q||i()!==null||C()===p)return;const F=f(),se=c();I(null),d(p);const be=ne(F,q),Y=$e(be);try{const te=await m().setChrome({sessionID:F,profileId:q,enabled:p},T(se));Se(F,q,te,Y)}catch(te){I(U(te))}finally{d(null)}},_=async()=>{const p=x();if(!p||u())return;const q=f(),F=c();I(null),g(!0);const se=ne(q,p),be=$e(se);try{const Y=await m().resetSession({sessionID:q,profileId:p},T(F));Se(q,p,Y,be),r.toast.show({title:`${K(p,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){I(U(Y))}finally{g(!1)}},k=()=>{const p=x();!p||R()||Ee(p,c(),!0).then(()=>{r.signal.aborted||P(Date.now())})},Q=`${n}-mode`,V=`${n}-mode-hint`,rt=`${n}-chrome`,nt=`${n}-chrome-hint`;return(()=>{var p=Hr(),q=p.firstChild,F=q.firstChild,se=F.firstChild,be=se.nextSibling,Y=F.nextSibling,te=Y.firstChild,Te=q.nextSibling,zt=Te.firstChild,pr=zt.firstChild,Ct=zt.nextSibling,Lt=Ct.nextSibling,Et=Te.nextSibling,Rt=Et.firstChild,gr=Rt.firstChild,$t=Rt.nextSibling,jt=$t.nextSibling,Bt=Et.nextSibling,Tt=Bt.firstChild,mr=Tt.firstChild,it=mr.nextSibling,fr=it.firstChild,hr=Tt.nextSibling,Ot=Bt.nextSibling,St=Ot.firstChild;return e.insert(be,J),e.insert(Y,e.createComponent(s.Show,{get when(){return z()?.subscriptionType},children:$=>(()=>{var D=Kt();return e.insert(D,$),D})()}),te),e.insert(te,ke),e.insert(p,e.createComponent(s.Show,{get when(){return x()},children:$=>e.createComponent(bt,{get profileId(){return $()},get directory(){return c()}})}),Te),e.insert(p,e.createComponent(s.Show,{get when(){return ve()},children:$=>(()=>{var D=Qr(),B=D.firstChild,M=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(M,$),e.effect(()=>e.setAttribute(D,"title",$())),D})()}),Te),e.insert(p,e.createComponent(s.Show,{get when(){return Pe()},children:$=>(()=>{var D=Vr(),B=D.firstChild,M=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(M,$),e.effect(()=>e.setAttribute(D,"title",$())),D})()}),Te),e.setAttribute(pr,"id",Q),e.setAttribute(Ct,"aria-labelledby",Q),e.insert(Ct,e.createComponent(s.For,{each:kt,children:$=>{const D=()=>N()===$.id,B=()=>o()===$.id;return(()=>{var M=Yt(),Ie=M.firstChild;return M.$$click=()=>{ie($.id)},e.setAttribute(M,"aria-describedby",V),e.insert(Ie,()=>$.label),e.insert(M,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var j=Jt();return e.insert(j,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),j}})}}),null),e.effect(j=>{var ae=D(),le=o()!==null;return ae!==j.e&&e.setAttribute(M,"aria-pressed",j.e=ae),le!==j.t&&(M.disabled=j.t=le),j},{e:void 0,t:void 0}),M})()}})),e.setAttribute(Lt,"id",V),e.insert(Lt,()=>Be().detail),e.setAttribute(gr,"id",rt),e.setAttribute($t,"aria-labelledby",rt),e.insert($t,e.createComponent(s.For,{each:nn,children:$=>{const D=()=>C()===$.enabled,B=()=>i()===$.enabled;return(()=>{var M=Yt(),Ie=M.firstChild;return M.$$click=()=>{b($.enabled)},e.setAttribute(M,"aria-describedby",nt),e.insert(Ie,()=>$.label),e.insert(M,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var j=Jt();return e.insert(j,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),j}})}}),null),e.effect(j=>{var ae=D(),le=i()!==null;return ae!==j.e&&e.setAttribute(M,"aria-pressed",j.e=ae),le!==j.t&&(M.disabled=j.t=le),j},{e:void 0,t:void 0}),M})()}})),e.setAttribute(jt,"id",nt),e.insert(jt,()=>C()?"Claude can drive your browser via the Claude in Chrome extension.":"Uses your Claude settings. Turn on to let Claude drive your browser."),it.$$click=k,e.insert(it,e.createComponent(s.Show,{get when(){return R()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),fr),e.insert(hr,e.createComponent(s.Show,{get when(){return y()},get fallback(){return(()=>{var $=Xt();return e.insert($,()=>R()?"Loading quota...":"Click Refresh to load quota."),$})()},children:$=>e.createComponent(s.Show,{get when(){return e.memo(()=>!$().error)()&&$().buckets.length>0},get fallback(){return(()=>{var D=Xt();return e.insert(D,()=>$().error??"No quota data available."),D})()},get children(){return[e.createComponent(s.For,{get each(){return $().buckets},children:D=>{const B=Math.max(0,Math.min(100,Math.round(D.remainingPercent))),M=un(B),Ie=st(D.resetLabel);return(()=>{var j=Jr(),ae=j.firstChild,le=ae.firstChild,Ft=le.firstChild,vr=ae.nextSibling,Nt=vr.firstChild;return e.insert(le,()=>D.label,Ft),e.insert(Ft,`${B}% left`),e.insert(ae,e.createComponent(s.Show,{when:Ie,get children(){var Ut=Kr();return e.insert(Ut,Ie),Ut}}),null),e.setAttribute(Nt,"data-tone",M),e.setStyleProperty(Nt,"width",`${B}%`),j})()}}),e.createComponent(s.Show,{get when(){return $().activity.length>0},get children(){var D=Gr();return e.insert(D,e.createComponent(s.For,{get each(){return $().activity},children:B=>(()=>{var M=Yr();return e.insert(M,()=>ar(B)),M})()})),D}})]}})})),e.insert(Ot,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return u()},class:"clm-action-btn",onClick:()=>{_()},children:"Reset session"}),St),e.insert(St,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),yt()},children:"Add profile"}),null),e.insert(St,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),qt()},children:"Manage"}),null),e.effect($=>{var D=_e(),B=fe(),M=R();return D!==$.e&&e.setAttribute(q,"title",$.e=D),B!==$.t&&e.setAttribute(se,"data-state",$.t=B),M!==$.a&&(it.disabled=$.a=M),$},{e:void 0,t:void 0,a:void 0}),p})()}const ur=t=>{const[n]=s.untrack(()=>pt(t)),[o]=s.untrack(()=>gt(t)),a=n(),i=o(),d=!!(a&&a.windows.length>0);if(i&&!i.error&&i.buckets.length>0&&(!d||i.fetchedAt>=a.at))return{percent:Math.max(...i.buckets.map(u=>u.usedPercent)),lines:i.buckets.map(u=>{const g=st(u.resetLabel);return`${u.label}: ${Math.round(u.usedPercent)}% used${g?`, ${g}`:""}`})};if(a&&a.windows.length>0)return{percent:Math.max(...a.windows.map(u=>u.usedPercent)),lines:a.windows.map(u=>{const g=dn[u.name]??u.name.replace(/_/g," "),l=u.resetLabel?st(u.resetLabel):"";return`${g}: ${u.usedPercent}% used${l?`, ${l}`:""}`})}};r.add(ce.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!et(n))return;const o=t.session.id,a=t.session.directory,[i]=s.untrack(()=>ut(o,n)),[d]=s.untrack(()=>ze(n)),[u]=s.untrack(()=>G(n));or(o,n,a);const g=i(),l=d(),I=u(),w=g?.mode??"auto",P=K(n,g),L=l?.status==="unauthenticated"||l?.status==="expired",x=rn[w];let f,c="Standby";g?.busy?(f="success",c="Running"):I?.active?(f="warning",c="Signing in..."):L?(f="warning",c="Sign in required"):g?.lastError?(f="danger",c="Error"):g?.connected&&(f="success",c="Connected");const h=`${P} — ${c}`,y=ur(n);if(!y)return{icon:"brain",label:x,title:h,tone:f};const R=Math.min(100,Math.max(0,Math.round(y.percent/He)*He)),z=y.percent>=90?"danger":y.percent>=75?"warning":void 0;return{icon:r.icons[`quota${R}`]??"brain",label:y.percent>=75?`${Math.round(y.percent)}% · ${x}`:x,title:`${h}
${y.lines.join(`
`)}`,tone:z??f}},menu:t=>dr(t)});const wt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(et(n))return n;const o=await me(t)??A()??[];if(o.length!==0)return o.length===1?o[0].id:s.runWithOwner(v,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return r.add(ce.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";yt(n||void 0)}})),r.add(ce.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{qt()}})),r.add(ce.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await wt(t.directory);if(!n)return;const o=ne(t.sessionID,n),a=$e(o);try{const i=await m().resetSession({sessionID:t.sessionID,profileId:n},T(t.directory));Se(t.sessionID,n,i,a),r.toast.show({title:`${K(n,i)} session reset`,variant:"success"})}catch(i){r.toast.show({title:"Failed to reset Claude session",description:U(i),variant:"error"})}}})),r.add(ce.Command,()=>({id:"chrome",title:"Claude Multiuser: Toggle Claude in Chrome",section:"session",slash:{name:"claude-chrome"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session",variant:"default"});return}const n=await wt(t.directory);if(!n)return;const o=ne(t.sessionID,n);try{const a=await m().getState({sessionID:t.sessionID,profileId:n},T(t.directory)),i=$e(o),d=await m().setChrome({sessionID:t.sessionID,profileId:n,enabled:!a.chrome},T(t.directory));Se(t.sessionID,n,d,i),r.toast.show({title:`Claude in Chrome ${d.chrome?"on":"off"}`,description:d.chrome?"Make sure the Claude in Chrome extension is installed and connected.":void 0,variant:"success"})}catch(a){r.toast.show({title:"Failed to toggle Claude in Chrome",description:U(a),variant:"error"})}}})),r.add(ce.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=Z(),n=await wt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=K(n,void 0),a=r.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const i=await Ee(n,t?.directory,!0);if(!i||r.signal.aborted)return;r.toast.show({title:i.error?`${o} quota error`:`${o} Quota & Resets`,description:gn(i),variant:i.error?"error":"default",duration:1e4})}catch(i){r.toast.show({title:`${o} quota error`,description:U(i),variant:"error"})}finally{a.dismiss()}}})),()=>{for(const t of Mt)try{t()}catch{}for(const t of oe.values())try{t.dismiss()}catch{}oe.clear(),ge.clear(),ye.clear(),we.clear(),Ae.clear(),Me.clear(),Qe.clear(),Ve.clear(),Ge.clear(),ue.clear(),lt.clear(),re.clear(),Je.clear(),dt.clear(),qe.clear(),Ce.clear(),pe.clear(),Ye.clear()}}});e.delegateEvents(["click"]);exports.default=bn;
