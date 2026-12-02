"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),ue=require("@opencode/plugin/gui"),Xt=require("@opencode/plugin/rpc"),T={anyOf:[{type:"string"},{type:"null"}]},Zt={anyOf:[{type:"number"},{type:"null"}]},Ft={type:"string",enum:["auto","accept-edits","default","plan"]},er={type:"string",enum:["default","discovered","config","custom"]},tr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},Re={type:"object",properties:{status:tr,accountEmail:T,subscriptionType:T,credentialExpiresAt:T,checkedAt:Zt,message:T},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},ze={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:er,removable:{type:"boolean"},auth:Re},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},rr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},nr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},ir={type:"object",properties:{profileId:{type:"string"},status:nr,auth:Re,authUrl:T,commandHint:T,message:T},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Dt={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},ct={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:Ft,busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:T,autoCompactWindow:{type:"number"},lastError:T},required:["sessionID","profileId","profileName","mode","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},ar={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},or={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},sr={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:ar},activity:{type:"array",items:or},credentialExpiresAt:T,error:T},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},lr=Xt.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:ze}},required:["profiles"],additionalProperties:!1}},getState:{input:Dt,output:ct},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:Ft},required:["sessionID","profileId","mode"],additionalProperties:!1},output:ct},resetSession:{input:Dt,output:ct},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:sr},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:ze,profiles:{type:"array",items:ze},auth:Re},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:ze}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:Re},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:ir},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:ze},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:rr,authUrl:T,commandHint:T,message:T},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:Re},required:["profileId","auth"],additionalProperties:!1}}}});var dt=e.template("<p class=clm-auth-sub>"),qe=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),cr=e.template("<div class=clm-code-row>"),Le=e.template("<div class=clm-auth-actions>"),dr=e.template("<div class=clm-auth-box>"),ur=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),pr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),mr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),Ye=e.template("<div class=clm-dlg-footer>"),At=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Mt=e.template("<div class=clm-dlg>"),gr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),fr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),hr=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),vr=e.template("<div class=clm-switch-group>"),br=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),yr=e.template("<p class=clm-field-error>"),wr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Cr=e.template('<p class="clm-field-hint clm-mono">'),Sr=e.template("<div class=clm-profile-list>"),xr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),$r=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),zt=e.template("<p class=clm-field-hint>"),kr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),qt=e.template("<span class=clm-chip>"),_r=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Pr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Ir=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Dr=e.template("<span class=clm-check-icon aria-hidden=true>"),Ar=e.template("<button type=button class=clm-seg-btn><span>"),Lt=e.template("<p class=clm-hint>"),Mr=e.template("<div class=clm-usage-footer>"),zr=e.template("<span class=clm-usage-reset>"),qr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Lr=e.template("<span>");const Ee=1e4,Er=4e5,Rr=10080*60*1e3,Br=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,jr=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),Fr={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},ut=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}];function U(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const C=r.message;if(typeof C=="string"&&C.trim().length>0)return C}try{const C=JSON.stringify(r);return C===void 0?String(r):C}catch{return String(r)}}function Nr(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function Tr(r){const C=/^claude(\d+)$/.exec(r);return C?`Claude ${C[1]}`:r==="claude"?"Claude":r}function Et(r){const $=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if($.length===0)return"";let h;return $[0]==="claude"?$.length===1?h="claude":$.length===2&&/^\d+$/.test($[1])?h=`claude${$[1]}`:h=$.join("-"):$[0].startsWith("claude")?h=$.join("-"):h=`claude-${$.join("-")}`,h.slice(0,48).replace(/-+$/,"")}function Rt(r,C,$){const h=r.trim();return h?h==="claude"||h==="claude-agent"?`ID "${h}" is reserved so the built-in Claude Agent remains untouched.`:C.some(_=>_.id===h)?`A Claude profile with ID "${h}" already exists.`:jr.has(h)||$.has(h)?`ID "${h}" conflicts with a built-in OpenCode provider.`:h.length<2||h.length>48?"Profile ID must be between 2 and 48 characters.":Br.test(h)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function Bt(r,C,$){const h=r.trim()||"claude-custom",_=h.startsWith("claude")?`.${h}`:`.claude-${h}`;for(const Q of C){const F=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(Q.configDir);if(F&&F[1])return`${F[1]}${F[2]}${_}`}return $==="windows"?`~\\${_}`:`~/${_}`}function jt(r){const C=typeof r=="number"&&Number.isFinite(r)&&r>0?r:Er;return C>=1e3?`${Math.round(C/1e3)}k`:String(C)}function Ur(r){const C=r.trim().replace(/^resets\s+/i,"");if(!C)return"";let $="";try{$=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if($){const h=` (${$})`;if(C.toLowerCase().endsWith(h.toLowerCase()))return C.slice(0,-h.length).trim()}return C}function Nt(r){const C=Ur(r);return C?`resets ${C}`:""}function Or(r){return r<=15?"low":r<=40?"warn":"ok"}function Tt(r){const C=r.requests.toLocaleString("en-US"),$=r.sessions.toLocaleString("en-US"),h=r.sessions===1?"session":"sessions";return`${r.window}: ${C} req · ${$} ${h}`}function Wr(r,C){if(!r)return null;const $=Date.parse(r);if(!Number.isFinite($))return null;const h=$-C;if(h>Rr)return null;if(h<=0)return"Claude credentials expired. Sign in again to continue.";const _=Math.max(1,Math.ceil(h/6e4)),Q=Math.floor(_/1440),F=Math.ceil(_/60),te=Q>=1?`${Q} ${Q===1?"day":"days"}`:F>=1?`${F} ${F===1?"hour":"hours"}`:`${_}m`,Ce=new Date($).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${te} (${Ce}).`}function Hr(r){if(r.error)return r.error;const C=r.buckets.map($=>{const h=Math.max(0,Math.min(100,Math.round($.remainingPercent))),_=Nt($.resetLabel);return`${$.label}: ${h}% left${_?` · ${_}`:""}`});return r.activity.length>0&&C.push(r.activity.map(Tt).join(" · ")),C.length>0?C.join(`
`):"No quota data available."}function Gr(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function Kr(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function Vr(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function pt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const Qr=`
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
`,Jr=ue.Plugin.define({setup(r){r.add(ue.Style,Qr);const C=s.getOwner(),$=(t,n)=>s.runWithOwner(C,()=>r.dialogs.open(t,n)),h=()=>r.client.rpc(lr),[_,Q]=s.createSignal(void 0);let F=null,te=0,Ce=0;const pe=new Map,me=new Set,Se=new Set,xe=new Map,Be=new Map,je=new Map,Fe=new Map,$e=new Map,Xe=new Map,re=new Map,Ne=new Map,Ze=new Map,ke=new Set,ge=new Set,ne=new Map,Te=new Map,ie=new Map,Y=new Map,ae=(t,n)=>`${t}\0${n}`,Ue=t=>{const n=(Be.get(t)??0)+1;return Be.set(t,n),n},et=(t,n)=>{const o=ae(t,n);let l=pe.get(o);return l||(l=s.createSignal(void 0),pe.set(o,l)),l},mt=t=>{let n=$e.get(t);return n||(n=s.createSignal(void 0),$e.set(t,n)),n},gt=t=>{let n=Xe.get(t);return n||(n=s.createSignal(!1),Xe.set(t,n)),n},_e=t=>{let n=Ne.get(t);return n||(n=s.createSignal(void 0),Ne.set(t,n)),n},tt=t=>{let n=Ze.get(t);return n||(n=s.createSignal(!1),Ze.set(t,n)),n},H=t=>{let n=Te.get(t);return n||(n=s.createSignal(void 0),Te.set(t,n)),n},Pe=(t,n)=>{const[,o]=_e(t);ke.add(t),ne.delete(t),o(n)},Oe=t=>{for(const n of t)n.auth&&Pe(n.id,n.auth)},ft=t=>{ke.delete(t),ne.delete(t),Ne.get(t)?.[1](void 0),Te.get(t)?.[1](void 0),$e.get(t)?.[1](void 0),Y.get(t)?.dismiss(),Y.delete(t);const n=`\0${t}`;for(const o of me)o.endsWith(n)&&me.delete(o);for(const o of pe.keys())o.endsWith(n)&&pe.get(o)?.[1](void 0)},O=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),X=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},rt=()=>{const t=new Set,n=[],o=r.sessions.current()?.server;o&&(t.add(o.id),n.push(o));for(const l of r.servers.list()){if(t.has(l))continue;const a=r.servers.get(l);a?.builtin&&(t.add(l),n.push(a))}if(n.length===0)for(const l of r.servers.list()){const a=r.servers.get(l);if(a){n.push(a);break}}return n},We=async t=>{const n=rt(),o=r.sessions.current()?.location,l=[];t&&l.push({directory:t}),o&&o.directory!==t&&l.push(o),l.length===0&&l.push(void 0),await Promise.all(n.flatMap(a=>l.map(async u=>{try{a.data.location.provider.invalidate(u),a.data.location.model.invalidate(u),await Promise.all([a.data.location.provider.sync(u),a.data.location.model.sync(u)])}catch{}})))},oe=(t,n=!1)=>{const o=s.untrack(_);if(!n&&o!==void 0)return Promise.resolve(o);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&F)return F;if(!n&&te>0&&Date.now()-te<Ee)return Promise.resolve(void 0);const l=++Ce,a=h().listProfiles({},O(t)).then(u=>r.signal.aborted||l!==Ce?s.untrack(_):(te=0,Q(u.profiles),Oe(u.profiles),u.profiles)).catch(()=>{l===Ce&&(te=Date.now())}).finally(()=>{F===a&&(F=null)});return F=a,a},He=t=>{if(!t)return!1;const n=_();return n===void 0?Nr(t):n.some(o=>o.id===t)},nt=t=>_()?.find(n=>n.id===t),G=(t,n)=>{if(n?.profileName)return n.profileName;const o=nt(t);return o?.name?o.name:Tr(t)},Ge=(t,n,o,l)=>{const a=ae(t,n);if(l!==void 0){const g=je.get(a)??0;if(l<g)return;je.set(a,l)}else je.set(a,Be.get(a)??0);const[,u]=et(t,n);me.add(a),xe.delete(a),u(o)},Ke=(t,n,o,l=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const a=ae(t,n);if(!l){if(me.has(a)||Se.has(a))return Promise.resolve();const m=xe.get(a);if(m!==void 0&&Date.now()-m<Ee)return Promise.resolve()}const u=Ue(a);Se.add(a);const g=h().getState({sessionID:t,profileId:n},O(o)).then(m=>{r.signal.aborted||Ge(t,n,m,u)}).catch(()=>{xe.set(a,Date.now())}).finally(()=>{Se.delete(a)});return Fe.set(a,g),g.finally(()=>{Fe.get(a)===g&&Fe.delete(a)}),g},fe=(t,n,o=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const l=t??"*";if(!o){if(t&&ke.has(t)||ge.has(l))return Promise.resolve(void 0);const a=ne.get(l);if(a!==void 0&&Date.now()-a<Ee)return Promise.resolve(void 0)}return ge.add(l),t&&tt(t)[1](!0),h().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},O(n)).then(a=>{if(!r.signal.aborted){ne.delete(l);for(const u of a.statuses)Pe(u.profileId,u.auth);return a}}).catch(()=>{ne.set(l,Date.now())}).finally(()=>{ge.delete(l),t&&tt(t)[1](!1)})},Ut=(t,n,o)=>{if(!t||!n)return;const l=ae(t,n),a=!me.has(l)&&!Se.has(l)&&(()=>{const g=xe.get(l);return g===void 0||Date.now()-g>=Ee})(),u=!ke.has(n)&&!ge.has(n)&&!ge.has("*")&&(()=>{const g=ne.get(n);return g===void 0||Date.now()-g>=Ee})();!a&&!u||queueMicrotask(()=>{s.untrack(()=>{oe(o),a&&Ke(t,n,o,!1),u&&fe(n,o,!1)})})},Ie=(t,n,o=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const l=re.get(t);if(l&&!o)return l;const[,a]=mt(t),[,u]=gt(t);u(!0);const g=h().getUsage({profileId:t,force:o},O(n)).then(m=>{if(!r.signal.aborted)return re.get(t)===g&&a(m),m}).catch(m=>{if(r.signal.aborted)return;const c={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(m)};return re.get(t)===g&&a(c),c}).finally(()=>{re.get(t)===g&&(re.delete(t),u(!1))});return re.set(t,g),g},ht=async(t,n)=>{const o=X(),l=n??o?.directory,a=[fe(t,l,!0),oe(l,!0),Ie(t,l,!0)],u=new Set;o&&(u.add(o.sessionID),a.push(Ke(o.sessionID,t,l,!0)));const g=`\0${t}`;for(const m of pe.keys()){if(!m.endsWith(g))continue;const c=m.slice(0,-g.length);!c||u.has(c)||(u.add(c),a.push(Ke(c,t,l,!0)))}await Promise.all(a)},it=async(t,n)=>{const o=r.screen.current();if(!o)return!1;const l=()=>{const a=o.composer.model(),u=r.sessions.current()?.server??rt()[0],g=n?{directory:n}:r.sessions.current()?.location,c=(u?.data.location.model.list(g)??[]).filter(y=>y.providerID===t),P=[];a?.modelID&&c.some(y=>(y.modelID??y.id)===a.modelID)&&P.push(a.modelID);for(const y of c){const b=y.modelID??y.id;b&&!P.includes(b)&&P.push(b)}for(const y of["claude-opus-5-5","claude-sonnet-5-5"])P.includes(y)||P.push(y);for(const y of P)if(o.composer.setModel({providerID:t,modelID:y}))return!0;return!1};return l()?!0:(await We(n),l())},vt=async(t,n)=>{const[o,l]=H(t),a=s.untrack(o);a&&l({...a,cancelling:!0});try{await h().cancelLogin({profileId:t},O(n))}catch(u){r.toast.show({title:"Failed to cancel sign-in",description:U(u),variant:"error"})}finally{const u=s.untrack(o);u&&u.cancelling&&l({...u,cancelling:!1})}},Ot=async(t,n,o)=>{const l=n.trim();if(!l)return!1;const[a,u]=H(t),g=s.untrack(a);g&&u({...g,submittingCode:!0});try{const m=await h().submitLoginCode({profileId:t,code:l},O(o));if(!m.submitted){const c=s.untrack(a);c&&u({...c,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return m.submitted}catch(m){const c=s.untrack(a);return c&&u({...c,submittingCode:!1,message:U(m)}),!1}finally{const m=s.untrack(a);m&&m.submittingCode&&u({...m,submittingCode:!1})}},Wt=t=>{const[n,o]=H(t),l=s.untrack(n);l&&!l.active&&o(void 0)},De=(t,n,o)=>{if(r.signal.aborted)return Promise.resolve(void 0);const l=ie.get(t);if(l)return l;const a=G(t,void 0),[,u]=H(t);u({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),Y.get(t)?.dismiss();const g=r.toast.show({title:`Signing in to ${a}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{vt(t,n)}}]});Y.set(t,g);const m=h().loginProfile({profileId:t},O(n)).then(async c=>{if(!r.signal.aborted){if(Pe(c.profileId,c.auth),u({profileId:c.profileId,active:!1,phase:c.status,authUrl:c.authUrl,commandHint:c.commandHint,message:c.message,submittingCode:!1,cancelling:!1}),c.status==="authenticated"){if(await ht(c.profileId,n),r.signal.aborted)return c;r.toast.show({title:`${G(c.profileId,void 0)} signed in`,description:c.auth.accountEmail?`Signed in as ${c.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else c.status==="cancelled"?r.toast.show({title:`${G(c.profileId,void 0)} sign-in cancelled`,variant:"default"}):c.status==="tty_required"?r.toast.show({title:`${G(c.profileId,void 0)} requires terminal sign-in`,description:c.commandHint??c.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:c.status==="timeout"?`${G(c.profileId,void 0)} sign-in timed out`:`${G(c.profileId,void 0)} sign-in failed`,description:c.message??c.auth.message??void 0,variant:"error"});return c}}).catch(c=>{if(r.signal.aborted)return;const P=U(c);u({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:P,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${a} sign-in failed`,description:P,variant:"error"})}).finally(()=>{ie.get(t)===m&&ie.delete(t),Y.get(t)===g&&Y.delete(t),g.dismiss()});return ie.set(t,m),m},bt=[],Ve=h().events;Ve?.on&&bt.push(Ve.on("profilesChanged",t=>{const n=t?.data;n&&(te=0,Q(n.profiles),Oe(n.profiles),n.reason==="removed"&&ft(n.profileId),We(X()?.directory))},{signal:r.signal}),Ve.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[o,l]=H(n.profileId),a=s.untrack(o),u=Vr(n.phase),g=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?a?.authUrl??null:null);l({profileId:n.profileId,active:u,phase:n.phase,authUrl:g,commandHint:n.commandHint??(n.phase==="tty_required"?a?.commandHint??null:null),message:n.message,submittingCode:u?a?.submittingCode??!1:!1,cancelling:u?a?.cancelling??!1:!1}),n.phase==="authenticated"&&!ie.has(n.profileId)&&ht(n.profileId,X()?.directory)},{signal:r.signal}),Ve.on("authChanged",t=>{const n=t?.data;n&&(Pe(n.profileId,n.auth),n.auth.status==="authenticated"&&!ie.has(n.profileId)&&$e.get(n.profileId)?.[0]()?.error&&Ie(n.profileId,X()?.directory,!0))},{signal:r.signal})),queueMicrotask(()=>{oe()});function at(t){const[n,o]=s.createSignal(""),[l,a]=s.createSignal(null);let u;s.onCleanup(()=>{u!==void 0&&clearTimeout(u)});const g=()=>_e(t.profileId)[0](),m=()=>tt(t.profileId)[0](),c=()=>H(t.profileId)[0](),P=()=>{const f=g()?.status;return f==="unauthenticated"||f==="expired"},y=()=>{const f=c();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:P()||!!(t.showWhenHealthy&&g()?.status==="authenticated")},b=async(f,d)=>{try{await r.system.copy(f),a(d),u!==void 0&&clearTimeout(u),u=setTimeout(()=>{u=void 0,!r.signal.aborted&&l()===d&&a(null)},1800)}catch(w){r.toast.show({title:"Copy failed",description:U(w),variant:"error"})}},A=async()=>{const f=n().trim();if(!f)return;await Ot(t.profileId,f,t.directory)&&o("")},I=()=>{const f=c();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||P()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return y()},get children(){var f=dr();return e.insert(f,e.createComponent(s.Show,{get when(){return c()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return c()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return P()},get fallback(){return e.createComponent(s.Show,{get when(){return c()?.phase==="error"||c()?.phase==="timeout"},get fallback(){return(()=>{var d=qe(),w=d.firstChild,S=w.nextSibling,E=S.firstChild;return e.insert(w,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(E,(()=>{var q=e.memo(()=>!!g()?.accountEmail);return()=>q()?`Signed in as ${g().accountEmail}`:"Signed in to Claude"})()),d})()},get children(){return[(()=>{var d=qe(),w=d.firstChild,S=w.nextSibling,E=S.firstChild;return e.insert(w,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(E,()=>pt(c().phase)),e.insert(S,e.createComponent(s.Show,{get when(){return c()?.message},get children(){var q=dt();return e.insert(q,()=>c().message),q}}),null),d})(),(()=>{var d=Le();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{De(t.profileId,t.directory)},children:"Try again"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>Wt(t.profileId),children:"Dismiss"}),null),d})()]}})},get children(){return[(()=>{var d=qe(),w=d.firstChild,S=w.nextSibling,E=S.firstChild;return e.insert(w,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>g()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(S,e.createComponent(s.Show,{get when(){return c()?.message??g()?.message},children:q=>(()=>{var j=dt();return e.insert(j,q),j})()}),null),d})(),(()=>{var d=Le();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{De(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{fe(t.profileId,t.directory,!0)},children:"Recheck"}),null),d})()]}})},get children(){return[(()=>{var d=qe(),w=d.firstChild,S=w.nextSibling,E=S.firstChild;return e.insert(w,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(E,()=>c()?.message??"Interactive terminal required. Run this command to sign in:"),d})(),e.createComponent(s.Show,{get when(){return c()?.commandHint},children:d=>(()=>{var w=ur(),S=w.firstChild;return e.insert(S,d),e.insert(w,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return l()==="cmd"?"check-small":"copy"},onClick:()=>{b(d(),"cmd")},get children(){return l()==="cmd"?"Copied":"Copy"}}),null),w})()}),(()=>{var d=Le();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return m()},onClick:()=>{fe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{De(t.profileId,t.directory)},children:"Retry"}),null),d})()]}})},get children(){return[(()=>{var d=qe(),w=d.firstChild,S=w.nextSibling,E=S.firstChild;return e.insert(w,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(E,()=>pt(c().phase)),e.insert(S,e.createComponent(s.Show,{get when(){return e.memo(()=>!!c()?.message)()&&c().message!==pt(c().phase)},get children(){var q=dt();return e.insert(q,()=>c().message),q}}),null),d})(),e.createComponent(s.Show,{get when(){return c()?.authUrl},children:d=>(()=>{var w=Le();return e.insert(w,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(d()),children:"Open link"}),null),e.insert(w,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return l()==="url"?"check-small":"copy"},onClick:()=>{b(d(),"url")},get children(){return l()==="url"?"Copied":"Copy"}}),null),w})()}),e.createComponent(s.Show,{get when(){return c()?.phase==="awaiting_code"},get children(){var d=cr();return e.insert(d,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:o,onSubmit:()=>{A()},get disabled(){return c()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return c()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{A()},children:"Submit"}),null),d}}),(()=>{var d=Le();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return c()?.cancelling},onClick:()=>{vt(t.profileId,t.directory)},children:"Cancel"})),d})()]}})),e.effect(d=>{var w=I(),S=P()||c()?.phase==="error"?"alert":void 0;return w!==d.e&&e.setAttribute(f,"data-tone",d.e=w),S!==d.t&&e.setAttribute(f,"role",d.t=S),d},{e:void 0,t:void 0}),f}})}function Ht(t,n){$(o=>{const[l,a]=s.createSignal(!1),[u,g]=s.createSignal(!1),[m,c]=s.createSignal(null),P=async()=>{if(!u()){c(null),g(!0);try{const y=await h().removeProfile({profileId:t.id,deleteConfigDir:l()},O(n));Q(y.profiles),Oe(y.profiles),ft(y.removedId),await We(n),r.screen.current()?.composer.model()?.providerID===y.removedId&&y.profiles.length>0&&await it(y.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:y.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(y){c(U(y))}finally{g(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var y=Ye();return e.insert(y,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return u()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(y,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return u()},onClick:()=>{P()},children:"Remove profile"}),null),y})()},get children(){var y=mr(),b=y.firstChild,A=b.nextSibling;return e.insert(b,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(A,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return l()},onChange:a,get disabled(){return u()}})),e.insert(y,e.createComponent(s.Show,{get when(){return l()},get children(){var I=pr(),f=I.firstChild,d=f.nextSibling,w=d.firstChild,S=w.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(S,()=>t.configDir),I}}),null),e.insert(y,e.createComponent(s.Show,{get when(){return m()},children:I=>(()=>{var f=At(),d=f.firstChild,w=d.nextSibling;return e.insert(d,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(w,I),f})()}),null),y}})})}function ot(t){const o=X()?.directory;oe(o),$(l=>{const a=t?.trim()??"",[u,g]=s.createSignal(a),[m,c]=s.createSignal(a?Et(a):""),[P,y]=s.createSignal(!1),[b,A]=s.createSignal(""),[I,f]=s.createSignal(!0),[d,w]=s.createSignal(!0),[S,E]=s.createSignal(!1),[q,j]=s.createSignal(null),[N,he]=s.createSignal(null),[z,W]=s.createSignal(!1),ve=s.createMemo(()=>{const x=new Set,v=new Set((_()??[]).map(p=>p.id)),i=o?{directory:o}:r.sessions.current()?.location;for(const p of rt()){const M=p.data.location.provider.list(i)??[];for(const R of M)v.has(R.id)||x.add(R.id)}return x}),Z=s.createMemo(()=>{const x=m().trim(),v=u().trim().length>0;return!x&&!v&&!P()?null:Rt(x,_()??[],ve())}),se=s.createMemo(()=>{const x=b().trim();return x||Bt(m(),_()??[],r.desktop?.os)}),le=()=>!S()&&u().trim().length>0&&Rt(m(),_()??[],ve())===null;s.createEffect(()=>{if(!z())return;const x=N();if(!x)return;const v=H(x.id)[0]();v&&!v.active&&v.phase==="authenticated"&&(W(!1),l.close())});const be=x=>{g(x),j(null),P()||c(Et(x))},ce=x=>{y(!0),c(x.toLowerCase()),j(null)},ye=async()=>{if(r.desktop)try{const v=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];v&&(A(v),j(null))}catch(x){j(U(x))}},J=async()=>{if(!le())return;const x=u().trim(),v=m().trim(),i=b().trim();j(null),E(!0);try{const p=await h().addProfile({name:x,id:v,...i?{configDir:i}:{}},O(o));Q(p.profiles),Oe(p.profiles),Pe(p.profile.id,p.auth),await We(o),d()&&await it(p.profile.id,o),r.toast.show({title:`Added ${p.profile.name}`,description:p.profile.configDir,variant:"success"}),I()&&p.auth.status!=="authenticated"?(he(p.profile),W(!0),De(p.profile.id,o)):l.close()}catch(p){j(U(p))}finally{E(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!N())()?`Sign in to ${N().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!N())()?`Profile "${N().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!N()},get fallback(){return(()=>{var x=Ye();return e.insert(x,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return l.close},get children(){return(()=>{const v=N()?.id;return v&&H(v)[0]()?.active?"Skip for now":"Done"})()}})),x})()},get children(){var x=Ye();return e.insert(x,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return S()},get onClick(){return l.close},children:"Cancel"}),null),e.insert(x,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return S()},get disabled(){return!le()},onClick:()=>{J()},children:"Add profile"}),null),x}})},get children(){var x=Mt();return e.insert(x,e.createComponent(s.Show,{get when(){return N()},get fallback(){return[(()=>{var v=gr();return v.firstChild,e.insert(v,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return u()},onInput:be,onSubmit:()=>{J()},get disabled(){return S()},autofocus:!0}),null),v})(),(()=>{var v=fr();return v.firstChild,e.insert(v,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return m()},onInput:ce,onSubmit:()=>{J()},get disabled(){return S()},get invalid(){return!!Z()}}),null),e.insert(v,e.createComponent(s.Show,{get when(){return Z()},get fallback(){return br()},children:i=>(()=>{var p=yr();return e.insert(p,i),p})()}),null),v})(),(()=>{var v=hr(),i=v.firstChild,p=i.nextSibling,M=p.firstChild,R=p.nextSibling,de=R.firstChild,K=de.nextSibling;return e.insert(M,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return Bt(m(),_()??[],r.desktop?.os)},get value(){return b()},onInput:ee=>{A(ee),j(null)},get disabled(){return S()}})),e.insert(p,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return S()},onClick:()=>{ye()},children:"Browse"})}}),null),e.insert(K,se),v})(),(()=>{var v=vr();return e.insert(v,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return I()},onChange:f,get disabled(){return S()}}),null),e.insert(v,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return d()},onChange:w,get disabled(){return S()}}),null),v})(),e.createComponent(s.Show,{get when(){return q()},children:v=>(()=>{var i=At(),p=i.firstChild,M=p.nextSibling;return e.insert(p,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(M,v),i})()})]},children:v=>[(()=>{var i=wr(),p=i.firstChild,M=p.firstChild,R=M.nextSibling;return e.insert(M,()=>v().name),e.insert(R,()=>v().id),i})(),(()=>{var i=Cr();return e.insert(i,()=>v().configDir),i})(),e.createComponent(at,{get profileId(){return v().id},directory:o,showWhenHealthy:!0})]})),x}})})}function yt(){const n=X()?.directory;$(o=>{const[l,a]=s.createSignal(!1),[u,g]=s.createSignal(null),m=async b=>{a(!0);try{await oe(n,!0),await fe(void 0,n,b)}finally{a(!1)}};queueMicrotask(()=>{m(!1)});const c=()=>r.screen.current()?.composer.model()?.providerID,P=async b=>{if(!u()){g(b);try{await it(b,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{g(null)}}},y=async b=>{if(r.desktop)try{await r.desktop.reveal(b)||r.toast.show({title:"Profile folder does not exist on disk yet",description:b,variant:"default"})}catch(A){r.toast.show({title:"Could not reveal folder",description:U(A),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var b=Ye();return e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return l()},onClick:()=>{m(!0)},children:"Refresh"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),ot()},children:"Add profile"}),null),e.insert(b,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),b})()},get children(){var b=Mt();return e.insert(b,e.createComponent(s.Show,{get when(){return _()!==void 0},get fallback(){return(()=>{var A=xr(),I=A.firstChild;return e.insert(A,e.createComponent(r.ui.Loader,{size:"small"}),I),A})()},get children(){return e.createComponent(s.Show,{get when(){return(_()??[]).length>0},get fallback(){return $r()},get children(){var A=Sr();return e.insert(A,e.createComponent(s.For,{get each(){return(_()??[]).map(I=>I.id)},children:I=>{const f=()=>nt(I),d=()=>_e(I)[0]()??f()?.auth,w=()=>H(I)[0](),S=()=>Gr(d()?.status),E=()=>Kr(f()?.source),q=()=>c()===I,j=()=>f()?.source==="config",N=()=>j()||f()?.removable===!1,he=()=>{const z=w();return z?z.active||z.phase==="tty_required"||z.phase==="error"||z.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:z=>(()=>{var W=kr(),ve=W.firstChild,Z=ve.firstChild,se=Z.firstChild,le=se.firstChild,be=le.nextSibling,ce=be.nextSibling,ye=ce.nextSibling,J=se.nextSibling,x=J.firstChild,v=Z.nextSibling;return e.insert(le,()=>z().name),e.insert(be,()=>z().id),e.insert(ce,()=>S().label),e.insert(se,e.createComponent(s.Show,{get when(){return E()},children:i=>(()=>{var p=qt();return e.insert(p,i),p})()}),ye),e.insert(ye,()=>jt(z().autoCompactWindow)),e.insert(Z,e.createComponent(s.Show,{get when(){return d()?.accountEmail||d()?.subscriptionType},get children(){var i=zt();return e.insert(i,()=>[d()?.accountEmail,d()?.subscriptionType].filter(Boolean).join(" · ")),i}}),J),e.insert(x,()=>z().configDir),e.insert(J,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${z().name}`},size:"small",variant:"ghost-muted",onClick:()=>{y(z().configDir)}})}})}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",get variant(){return q()?"neutral":"contrast"},get icon(){return q()?"check-small":void 0},get busy(){return u()===z().id},get disabled(){return q()||!r.screen.current()},onClick:()=>{P(z().id)},get children(){return q()?"In use":"Use"}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!w()?.active},onClick:()=>{De(z().id,n)},get children(){return d()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(v,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return N()},onClick:()=>Ht(z(),n),children:"Remove"}),null),e.insert(W,e.createComponent(s.Show,{get when(){return N()},get children(){var i=zt();return e.insert(i,()=>j()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),i}}),null),e.insert(W,e.createComponent(s.Show,{get when(){return he()},get children(){return e.createComponent(at,{get profileId(){return z().id},directory:n})}}),null),e.effect(i=>{var p=q()?"true":"false",M=S().tone,R=z().configDir;return p!==i.e&&e.setAttribute(W,"data-active",i.e=p),M!==i.t&&e.setAttribute(ce,"data-tone",i.t=M),R!==i.a&&e.setAttribute(x,"title",i.a=R),i},{e:void 0,t:void 0,a:void 0}),W})()})}})),A}})}})),b}})})}function Gt(t){const n=s.createUniqueId(),[o,l]=s.createSignal(null),[a,u]=s.createSignal(!1),[g,m]=s.createSignal(null),[c,P]=s.createSignal(Date.now());let y=s.untrack(()=>{const i=t.screen.composer.model()?.providerID;return He(i)?i:""});const b=()=>{const i=t.screen.composer.model()?.providerID;return He(i)?(y=i,i):y},A=()=>t.session.id,I=()=>t.session.directory,f=()=>{const i=b();return i?et(A(),i)[0]():void 0},d=()=>{const i=b();return i?mt(i)[0]():void 0},w=()=>{const i=b();return i?gt(i)[0]():!1},S=()=>{const i=b();return i?_e(i)[0]():void 0},E=()=>{const i=b();return i?H(i)[0]():void 0};s.createEffect(()=>{const i=A(),p=b(),M=I();p&&s.untrack(()=>{oe(M),Ke(i,p,M,!0),fe(p,M,!1),Ie(p,M,!1).then(()=>{r.signal.aborted||P(Date.now())})})});const q=()=>f()?.mode??"accept-edits",j=()=>ut.find(i=>i.id===q())??ut[1],N=()=>{const i=b();return i?nt(i):void 0},he=()=>{const i=b();return i?G(i,f()):"Claude"},z=()=>jt(f()?.autoCompactWindow??N()?.autoCompactWindow),W=()=>{const i=S()?.status;return i==="unauthenticated"||i==="expired"},ve=()=>{const i=f();return i?.busy?"busy":E()?.active||W()?"warning":i?.lastError?"error":i?.connected?"connected":"idle"},Z=()=>{const i=f();return i?.busy?"Running":E()?.active?"Signing in":W()?"Sign in required":i?.lastError?"Error":i?.connected?"Connected":"Standby"},se=()=>{const i=N()?.configDir,p=S()?.accountEmail;return`${he()} — ${Z()}${p?` · ${p}`:""}${i?` (${i})`:""}`},le=()=>g()??f()?.lastError??null,be=()=>W()||E()?.active?null:Wr(d()?.credentialExpiresAt??S()?.credentialExpiresAt,c()),ce=async i=>{const p=b();if(!p||o()!==null||q()===i)return;const M=A(),R=I();m(null),l(i);const de=ae(M,p),K=Ue(de);try{const ee=await h().setMode({sessionID:M,profileId:p,mode:i},O(R));Ge(M,p,ee,K)}catch(ee){m(U(ee))}finally{l(null)}},ye=async()=>{const i=b();if(!i||a())return;const p=A(),M=I();m(null),u(!0);const R=ae(p,i),de=Ue(R);try{const K=await h().resetSession({sessionID:p,profileId:i},O(M));Ge(p,i,K,de),r.toast.show({title:`${G(i,K)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(K){m(U(K))}finally{u(!1)}},J=()=>{const i=b();!i||w()||Ie(i,I(),!0).then(()=>{r.signal.aborted||P(Date.now())})},x=`${n}-mode`,v=`${n}-mode-hint`;return(()=>{var i=_r(),p=i.firstChild,M=p.firstChild,R=M.firstChild,de=R.nextSibling,K=M.nextSibling,ee=K.firstChild,Ae=p.nextSibling,Ct=Ae.firstChild,Kt=Ct.firstChild,st=Ct.nextSibling,St=st.nextSibling,xt=Ae.nextSibling,$t=xt.firstChild,Vt=$t.firstChild,Qe=Vt.nextSibling,Qt=Qe.firstChild,Jt=$t.nextSibling,kt=xt.nextSibling,lt=kt.firstChild;return e.insert(de,he),e.insert(K,e.createComponent(s.Show,{get when(){return S()?.subscriptionType},children:k=>(()=>{var D=qt();return e.insert(D,k),D})()}),ee),e.insert(ee,z),e.insert(i,e.createComponent(s.Show,{get when(){return b()},children:k=>e.createComponent(at,{get profileId(){return k()},get directory(){return I()}})}),Ae),e.insert(i,e.createComponent(s.Show,{get when(){return le()},children:k=>(()=>{var D=Pr(),B=D.firstChild,L=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(L,k),e.effect(()=>e.setAttribute(D,"title",k())),D})()}),Ae),e.insert(i,e.createComponent(s.Show,{get when(){return be()},children:k=>(()=>{var D=Ir(),B=D.firstChild,L=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(L,k),e.effect(()=>e.setAttribute(D,"title",k())),D})()}),Ae),e.setAttribute(Kt,"id",x),e.setAttribute(st,"aria-labelledby",x),e.insert(st,e.createComponent(s.For,{each:ut,children:k=>{const D=()=>q()===k.id,B=()=>o()===k.id;return(()=>{var L=Ar(),Je=L.firstChild;return L.$$click=()=>{ce(k.id)},e.setAttribute(L,"aria-describedby",v),e.insert(Je,()=>k.label),e.insert(L,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var V=Dr();return e.insert(V,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),V}})}}),null),e.effect(V=>{var we=D(),Me=o()!==null;return we!==V.e&&e.setAttribute(L,"aria-pressed",V.e=we),Me!==V.t&&(L.disabled=V.t=Me),V},{e:void 0,t:void 0}),L})()}})),e.setAttribute(St,"id",v),e.insert(St,()=>j().detail),Qe.$$click=J,e.insert(Qe,e.createComponent(s.Show,{get when(){return w()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),Qt),e.insert(Jt,e.createComponent(s.Show,{get when(){return d()},get fallback(){return(()=>{var k=Lt();return e.insert(k,()=>w()?"Loading quota...":"Click Refresh to load quota."),k})()},children:k=>e.createComponent(s.Show,{get when(){return e.memo(()=>!k().error)()&&k().buckets.length>0},get fallback(){return(()=>{var D=Lt();return e.insert(D,()=>k().error??"No quota data available."),D})()},get children(){return[e.createComponent(s.For,{get each(){return k().buckets},children:D=>{const B=Math.max(0,Math.min(100,Math.round(D.remainingPercent))),L=Or(B),Je=Nt(D.resetLabel);return(()=>{var V=qr(),we=V.firstChild,Me=we.firstChild,_t=Me.firstChild,Yt=we.nextSibling,Pt=Yt.firstChild;return e.insert(Me,()=>D.label,_t),e.insert(_t,`${B}% left`),e.insert(we,e.createComponent(s.Show,{when:Je,get children(){var It=zr();return e.insert(It,Je),It}}),null),e.setAttribute(Pt,"data-tone",L),e.setStyleProperty(Pt,"width",`${B}%`),V})()}}),e.createComponent(s.Show,{get when(){return k().activity.length>0},get children(){var D=Mr();return e.insert(D,e.createComponent(s.For,{get each(){return k().activity},children:B=>(()=>{var L=Lr();return e.insert(L,()=>Tt(B)),L})()})),D}})]}})})),e.insert(kt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return a()},class:"clm-action-btn",onClick:()=>{ye()},children:"Reset session"}),lt),e.insert(lt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),ot()},children:"Add profile"}),null),e.insert(lt,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),yt()},children:"Manage"}),null),e.effect(k=>{var D=se(),B=ve(),L=w();return D!==k.e&&e.setAttribute(p,"title",k.e=D),B!==k.t&&e.setAttribute(R,"data-state",k.t=B),L!==k.a&&(Qe.disabled=k.a=L),k},{e:void 0,t:void 0,a:void 0}),i})()}r.add(ue.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!He(n))return;const o=t.session.id,l=t.session.directory,[a]=s.untrack(()=>et(o,n)),[u]=s.untrack(()=>_e(n)),[g]=s.untrack(()=>H(n));Ut(o,n,l);const m=a(),c=u(),P=g(),y=m?.mode??"accept-edits",b=G(n,m),A=c?.status==="unauthenticated"||c?.status==="expired",I=Fr[y];let f,d="Standby";return m?.busy?(f="success",d="Running"):P?.active?(f="warning",d="Signing in..."):A?(f="warning",d="Sign in required"):m?.lastError?(f="danger",d="Error"):m?.connected&&(f="success",d="Connected"),{icon:"brain",label:I,title:`${b} — ${d}`,tone:f}},menu:t=>Gt(t)});const wt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(He(n))return n;const o=await oe(t)??_()??[];if(o.length!==0)return o.length===1?o[0].id:s.runWithOwner(C,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(l=>({title:l.name,description:l.configDir,value:l.id}))}))};return r.add(ue.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";ot(n||void 0)}})),r.add(ue.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{yt()}})),r.add(ue.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=X();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await wt(t.directory);if(!n)return;const o=ae(t.sessionID,n),l=Ue(o);try{const a=await h().resetSession({sessionID:t.sessionID,profileId:n},O(t.directory));Ge(t.sessionID,n,a,l),r.toast.show({title:`${G(n,a)} session reset`,variant:"success"})}catch(a){r.toast.show({title:"Failed to reset Claude session",description:U(a),variant:"error"})}}})),r.add(ue.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=X(),n=await wt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=G(n,void 0),l=r.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const a=await Ie(n,t?.directory,!0);if(!a||r.signal.aborted)return;r.toast.show({title:a.error?`${o} quota error`:`${o} Quota & Resets`,description:Hr(a),variant:a.error?"error":"default",duration:1e4})}catch(a){r.toast.show({title:`${o} quota error`,description:U(a),variant:"error"})}finally{l.dismiss()}}})),()=>{for(const t of bt)try{t()}catch{}for(const t of Y.values())try{t.dismiss()}catch{}Y.clear(),ie.clear(),pe.clear(),me.clear(),Se.clear(),xe.clear(),Be.clear(),je.clear(),Fe.clear(),$e.clear(),Xe.clear(),re.clear(),Ne.clear(),Ze.clear(),ke.clear(),ge.clear(),ne.clear(),Te.clear()}}});e.delegateEvents(["click"]);exports.default=Jr;
