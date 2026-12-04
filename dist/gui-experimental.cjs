"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),ce=require("@opencode/plugin/gui"),br=require("@opencode/plugin/rpc"),W={anyOf:[{type:"string"},{type:"null"}]},nr={anyOf:[{type:"number"},{type:"null"}]},Wt={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:nr,resetLabel:W},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},ir={type:"string",enum:["auto","accept-edits","default","plan"]},yr={type:"string",enum:["default","discovered","config","custom"]},wr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},We={type:"object",properties:{status:wr,accountEmail:W,subscriptionType:W,credentialExpiresAt:W,checkedAt:nr,message:W},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Oe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:yr,removable:{type:"boolean"},auth:We},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Cr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Sr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},$r={type:"object",properties:{profileId:{type:"string"},status:Sr,auth:We,authUrl:W,commandHint:W,message:W},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Ht={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},it={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:ir,chrome:{type:"boolean"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:W,autoCompactWindow:{type:"number"},lastError:W},required:["sessionID","profileId","profileName","mode","chrome","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},xr={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},kr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},_r={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:xr},activity:{type:"array",items:kr},credentialExpiresAt:W,error:W},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Pr=br.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Oe}},required:["profiles"],additionalProperties:!1}},getState:{input:Ht,output:it},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:ir},required:["sessionID","profileId","mode"],additionalProperties:!1},output:it},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:it},resetSession:{input:Ht,output:it},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:_r},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[Wt,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Oe,profiles:{type:"array",items:Oe},auth:We},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Oe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:$r},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Oe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Cr,authUrl:W,commandHint:W,message:W},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:Wt},required:["profileId"],additionalProperties:!1}}}});var $t=e.template("<p class=clm-auth-sub>"),Fe=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Ir=e.template("<div class=clm-code-row>"),Ne=e.template("<div class=clm-auth-actions>"),Dr=e.template("<div class=clm-auth-box>"),Ar=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),Mr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),qr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),at=e.template("<div class=clm-dlg-footer>"),Qt=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Vt=e.template("<div class=clm-dlg>"),zr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Lr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Er=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Rr=e.template("<div class=clm-switch-group>"),jr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),Br=e.template("<p class=clm-field-error>"),Tr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Or=e.template('<p class="clm-field-hint clm-mono">'),Fr=e.template("<div class=clm-profile-list>"),Nr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),Ur=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),Gt=e.template("<p class=clm-field-hint>"),Wr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),Kt=e.template("<span class=clm-chip>"),Hr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Claude in Chrome</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Qr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Vr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Jt=e.template("<span class=clm-check-icon aria-hidden=true>"),Yt=e.template("<button type=button class=clm-seg-btn><span>"),Xt=e.template("<p class=clm-hint>"),Gr=e.template("<div class=clm-usage-footer>"),Kr=e.template("<span class=clm-usage-reset>"),Jr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Yr=e.template("<span>");const Ue=1e4,Xr=4e5,Zr=10080*60*1e3,en=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,tn=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),rn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},xt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],nn=[{enabled:!1,label:"Off"},{enabled:!0,label:"On"}];function U(r){if(r instanceof Error)return r.message;if(typeof r=="string")return r;if(r&&typeof r=="object"){const v=r.message;if(typeof v=="string"&&v.trim().length>0)return v}try{const v=JSON.stringify(r);return v===void 0?String(r):v}catch{return String(r)}}function an(r){return!!(r&&r.startsWith("claude")&&r!=="claude-agent")}function on(r){const v=/^claude(\d+)$/.exec(r);return v?`Claude ${v[1]}`:r==="claude"?"Claude":r}function Zt(r){const $=r.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if($.length===0)return"";let m;return $[0]==="claude"?$.length===1?m="claude":$.length===2&&/^\d+$/.test($[1])?m=`claude${$[1]}`:m=$.join("-"):$[0].startsWith("claude")?m=$.join("-"):m=`claude-${$.join("-")}`,m.slice(0,48).replace(/-+$/,"")}function er(r,v,$){const m=r.trim();return m?m==="claude"||m==="claude-agent"?`ID "${m}" is reserved so the built-in Claude Agent remains untouched.`:v.some(A=>A.id===m)?`A Claude profile with ID "${m}" already exists.`:tn.has(m)||$.has(m)?`ID "${m}" conflicts with a built-in OpenCode provider.`:m.length<2||m.length>48?"Profile ID must be between 2 and 48 characters.":en.test(m)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function tr(r,v,$){const m=r.trim()||"claude-custom",A=m.startsWith("claude")?`.${m}`:`.claude-${m}`;for(const X of v){const H=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(H&&H[1])return`${H[1]}${H[2]}${A}`}return $==="windows"?`~\\${A}`:`~/${A}`}function rr(r){const v=typeof r=="number"&&Number.isFinite(r)&&r>0?r:Xr;return v>=1e3?`${Math.round(v/1e3)}k`:String(v)}function sn(r){const v=r.trim().replace(/^resets\s+/i,"");if(!v)return"";let $="";try{$=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if($){const m=` (${$})`;if(v.toLowerCase().endsWith(m.toLowerCase()))return v.slice(0,-m.length).trim()}return v}function ot(r){const v=sn(r);return v?`resets ${v}`:""}const He=5;function ln(r){const v='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(r<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}</svg>`;if(r>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const $=2.375,m=2*Math.PI*$,A=(r/100*m).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}<circle cx="8" cy="8" r="${$}" fill="none" stroke="currentColor" stroke-width="${2*$}" stroke-dasharray="${A} ${m.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const cn=Object.fromEntries(Array.from({length:100/He+1},(r,v)=>[`quota${v*He}`,ln(v*He)])),dn={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function un(r){return r<=15?"low":r<=40?"warn":"ok"}function ar(r){const v=r.requests.toLocaleString("en-US"),$=r.sessions.toLocaleString("en-US"),m=r.sessions===1?"session":"sessions";return`${r.window}: ${v} req · ${$} ${m}`}function pn(r,v){if(!r)return null;const $=Date.parse(r);if(!Number.isFinite($))return null;const m=$-v;if(m>Zr)return null;if(m<=0)return"Claude credentials expired. Sign in again to continue.";const A=Math.max(1,Math.ceil(m/6e4)),X=Math.floor(A/1440),H=Math.ceil(A/60),de=X>=1?`${X} ${X===1?"day":"days"}`:H>=1?`${H} ${H===1?"hour":"hours"}`:`${A}m`,De=new Date($).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${de} (${De}).`}function mn(r){if(r.error)return r.error;const v=r.buckets.map($=>{const m=Math.max(0,Math.min(100,Math.round($.remainingPercent))),A=ot($.resetLabel);return`${$.label}: ${m}% left${A?` · ${A}`:""}`});return r.activity.length>0&&v.push(r.activity.map(ar).join(" · ")),v.length>0?v.join(`
`):"No quota data available."}function gn(r){switch(r){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function fn(r){switch(r){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function hn(r){return r==="starting"||r==="awaiting_browser"||r==="awaiting_code"||r==="verifying"}function kt(r){switch(r){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const vn=`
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
`,bn=ce.Plugin.define({icons:cn,setup(r){r.add(ce.Style,vn);const v=s.getOwner(),$=(t,n)=>s.runWithOwner(v,()=>r.dialogs.open(t,n)),m=()=>r.client.rpc(Pr),[A,X]=s.createSignal(void 0);let H=null,de=0,De=0;const ye=new Map,we=new Set,Ae=new Set,Me=new Map,Qe=new Map,Ve=new Map,Ge=new Map,ue=new Map,st=new Map,_t=new Map,lt=new Set,re=new Map,Ke=new Map,ct=new Map,qe=new Set,Ce=new Set,pe=new Map,Je=new Map,me=new Map,oe=new Map,ne=(t,n)=>`${t}\0${n}`,Se=t=>{const n=(Qe.get(t)??0)+1;return Qe.set(t,n),n},dt=(t,n)=>{const o=ne(t,n);let a=ye.get(o);return a||(a=s.createSignal(void 0),ye.set(o,a)),a},ut=t=>{let n=_t.get(t);return n||(n=s.createSignal(void 0),_t.set(t,n)),n},pt=t=>{let n=ue.get(t);return n||(n=s.createSignal(void 0),ue.set(t,n)),n},Pt=t=>{let n=st.get(t);return n||(n=s.createSignal(!1),st.set(t,n)),n},ze=t=>{let n=Ke.get(t);return n||(n=s.createSignal(void 0),Ke.set(t,n)),n},mt=t=>{let n=ct.get(t);return n||(n=s.createSignal(!1),ct.set(t,n)),n},G=t=>{let n=Je.get(t);return n||(n=s.createSignal(void 0),Je.set(t,n)),n},Le=(t,n)=>{const[,o]=ze(t);qe.add(t),pe.delete(t),o(n)},Ye=t=>{for(const n of t)n.auth&&Le(n.id,n.auth)},It=t=>{qe.delete(t),pe.delete(t),Ke.get(t)?.[1](void 0),Je.get(t)?.[1](void 0),ue.get(t)?.[1](void 0),oe.get(t)?.dismiss(),oe.delete(t);const n=`\0${t}`;for(const o of we)o.endsWith(n)&&we.delete(o);for(const o of ye.keys())o.endsWith(n)&&ye.get(o)?.[1](void 0)},T=t=>({...t?{location:{directory:t}}:{},signal:r.signal}),Z=()=>{const t=r.sessions.current();if(!t)return;const n=t.directory??t.location?.directory;return{sessionID:t.id,directory:n}},gt=()=>{const t=new Set,n=[],o=r.sessions.current()?.server;o&&(t.add(o.id),n.push(o));for(const a of r.servers.list()){if(t.has(a))continue;const i=r.servers.get(a);i?.builtin&&(t.add(a),n.push(i))}if(n.length===0)for(const a of r.servers.list()){const i=r.servers.get(a);if(i){n.push(i);break}}return n},Xe=async t=>{const n=gt(),o=r.sessions.current()?.location,a=[];t&&a.push({directory:t}),o&&o.directory!==t&&a.push(o),a.length===0&&a.push(void 0),await Promise.all(n.flatMap(i=>a.map(async l=>{try{i.data.location.provider.invalidate(l),i.data.location.model.invalidate(l),await Promise.all([i.data.location.provider.sync(l),i.data.location.model.sync(l)])}catch{}})))},ge=(t,n=!1)=>{const o=s.untrack(A);if(!n&&o!==void 0)return Promise.resolve(o);if(r.signal.aborted)return Promise.resolve(void 0);if(!n&&H)return H;if(!n&&de>0&&Date.now()-de<Ue)return Promise.resolve(void 0);const a=++De,i=m().listProfiles({},T(t)).then(l=>r.signal.aborted||a!==De?s.untrack(A):(de=0,X(l.profiles),Ye(l.profiles),l.profiles)).catch(()=>{a===De&&(de=Date.now())}).finally(()=>{H===i&&(H=null)});return H=i,i},Ze=t=>{if(!t)return!1;const n=A();return n===void 0?an(t):n.some(o=>o.id===t)},ft=t=>A()?.find(n=>n.id===t),K=(t,n)=>{if(n?.profileName)return n.profileName;const o=ft(t);return o?.name?o.name:on(t)},$e=(t,n,o,a)=>{const i=ne(t,n);if(a!==void 0){const p=Ve.get(i)??0;if(a<p)return;Ve.set(i,a)}else Ve.set(i,Qe.get(i)??0);const[,l]=dt(t,n);we.add(i),Me.delete(i),l(o)},et=(t,n,o,a=!1)=>{if(!t||!n||r.signal.aborted)return Promise.resolve();const i=ne(t,n);if(!a){if(we.has(i)||Ae.has(i))return Promise.resolve();const g=Me.get(i);if(g!==void 0&&Date.now()-g<Ue)return Promise.resolve()}const l=Se(i);Ae.add(i);const p=m().getState({sessionID:t,profileId:n},T(o)).then(g=>{r.signal.aborted||$e(t,n,g,l)}).catch(()=>{Me.set(i,Date.now())}).finally(()=>{Ae.delete(i)});return Ge.set(i,p),p.finally(()=>{Ge.get(i)===p&&Ge.delete(i)}),p},xe=(t,n,o=!1)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=t??"*";if(!o){if(t&&qe.has(t)||Ce.has(a))return Promise.resolve(void 0);const i=pe.get(a);if(i!==void 0&&Date.now()-i<Ue)return Promise.resolve(void 0)}return Ce.add(a),t&&mt(t)[1](!0),m().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},T(n)).then(i=>{if(!r.signal.aborted){pe.delete(a);for(const l of i.statuses)Le(l.profileId,l.auth);return i}}).catch(()=>{pe.set(a,Date.now())}).finally(()=>{Ce.delete(a),t&&mt(t)[1](!1)})},or=(t,n,o)=>{if(!t||!n)return;const a=ne(t,n),i=!we.has(a)&&!Ae.has(a)&&(()=>{const p=Me.get(a);return p===void 0||Date.now()-p>=Ue})(),l=!qe.has(n)&&!Ce.has(n)&&!Ce.has("*")&&(()=>{const p=pe.get(n);return p===void 0||Date.now()-p>=Ue})();lt.has(n)||(lt.add(n),queueMicrotask(()=>{m().getLiveQuota({profileId:n},T(o)).then(p=>{const[g,c]=ut(n);p.live&&(!g()||p.live.at>g().at)&&c(p.live)}).catch(()=>lt.delete(n))})),!(!i&&!l)&&queueMicrotask(()=>{s.untrack(()=>{ge(o),i&&et(t,n,o,!1),l&&xe(n,o,!1)})})},Ee=(t,n,o=!1)=>{if(!t||r.signal.aborted)return Promise.resolve(void 0);const a=re.get(t);if(a&&!o)return a;const[,i]=pt(t),[,l]=Pt(t);l(!0);const p=m().getUsage({profileId:t,force:o},T(n)).then(g=>{if(!r.signal.aborted)return re.get(t)===p&&i(g),g}).catch(g=>{if(r.signal.aborted)return;const c={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return re.get(t)===p&&i(c),c}).finally(()=>{re.get(t)===p&&(re.delete(t),l(!1))});return re.set(t,p),p},Dt=async(t,n)=>{const o=Z(),a=n??o?.directory,i=[xe(t,a,!0),ge(a,!0),Ee(t,a,!0)],l=new Set;o&&(l.add(o.sessionID),i.push(et(o.sessionID,t,a,!0)));const p=`\0${t}`;for(const g of ye.keys()){if(!g.endsWith(p))continue;const c=g.slice(0,-p.length);!c||l.has(c)||(l.add(c),i.push(et(c,t,a,!0)))}await Promise.all(i)},ht=async(t,n)=>{const o=r.screen.current();if(!o)return!1;const a=()=>{const i=o.composer.model(),l=r.sessions.current()?.server??gt()[0],p=n?{directory:n}:r.sessions.current()?.location,c=(l?.data.location.model.list(p)??[]).filter(y=>y.providerID===t),I=[];i?.modelID&&c.some(y=>(y.modelID??y.id)===i.modelID)&&I.push(i.modelID);for(const y of c){const P=y.modelID??y.id;P&&!I.includes(P)&&I.push(P)}for(const y of["claude-opus-5-5","claude-sonnet-5-5"])I.includes(y)||I.push(y);for(const y of I)if(o.composer.setModel({providerID:t,modelID:y}))return!0;return!1};return a()?!0:(await Xe(n),a())},At=async(t,n)=>{const[o,a]=G(t),i=s.untrack(o);i&&a({...i,cancelling:!0});try{await m().cancelLogin({profileId:t},T(n))}catch(l){r.toast.show({title:"Failed to cancel sign-in",description:U(l),variant:"error"})}finally{const l=s.untrack(o);l&&l.cancelling&&a({...l,cancelling:!1})}},sr=async(t,n,o)=>{const a=n.trim();if(!a)return!1;const[i,l]=G(t),p=s.untrack(i);p&&l({...p,submittingCode:!0});try{const g=await m().submitLoginCode({profileId:t,code:a},T(o));if(!g.submitted){const c=s.untrack(i);c&&l({...c,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const c=s.untrack(i);return c&&l({...c,submittingCode:!1,message:U(g)}),!1}finally{const g=s.untrack(i);g&&g.submittingCode&&l({...g,submittingCode:!1})}},lr=t=>{const[n,o]=G(t),a=s.untrack(n);a&&!a.active&&o(void 0)},Re=(t,n,o)=>{if(r.signal.aborted)return Promise.resolve(void 0);const a=me.get(t);if(a)return a;const i=K(t,void 0),[,l]=G(t);l({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),oe.get(t)?.dismiss();const p=r.toast.show({title:`Signing in to ${i}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{At(t,n)}}]});oe.set(t,p);const g=m().loginProfile({profileId:t},T(n)).then(async c=>{if(!r.signal.aborted){if(Le(c.profileId,c.auth),l({profileId:c.profileId,active:!1,phase:c.status,authUrl:c.authUrl,commandHint:c.commandHint,message:c.message,submittingCode:!1,cancelling:!1}),c.status==="authenticated"){if(await Dt(c.profileId,n),r.signal.aborted)return c;r.toast.show({title:`${K(c.profileId,void 0)} signed in`,description:c.auth.accountEmail?`Signed in as ${c.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else c.status==="cancelled"?r.toast.show({title:`${K(c.profileId,void 0)} sign-in cancelled`,variant:"default"}):c.status==="tty_required"?r.toast.show({title:`${K(c.profileId,void 0)} requires terminal sign-in`,description:c.commandHint??c.message??void 0,variant:"default",duration:1e4}):r.toast.show({title:c.status==="timeout"?`${K(c.profileId,void 0)} sign-in timed out`:`${K(c.profileId,void 0)} sign-in failed`,description:c.message??c.auth.message??void 0,variant:"error"});return c}}).catch(c=>{if(r.signal.aborted)return;const I=U(c);l({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:I,submittingCode:!1,cancelling:!1}),r.toast.show({title:`${i} sign-in failed`,description:I,variant:"error"})}).finally(()=>{me.get(t)===g&&me.delete(t),oe.get(t)===p&&oe.delete(t),p.dismiss()});return me.set(t,g),g},Mt=[],je=m().events;je?.on&&Mt.push(je.on("profilesChanged",t=>{const n=t?.data;n&&(de=0,X(n.profiles),Ye(n.profiles),n.reason==="removed"&&It(n.profileId),Xe(Z()?.directory))},{signal:r.signal}),je.on("loginProgress",t=>{const n=t?.data;if(!n)return;const[o,a]=G(n.profileId),i=s.untrack(o),l=hn(n.phase),p=n.authUrl??(n.phase==="awaiting_browser"||n.phase==="awaiting_code"||n.phase==="verifying"?i?.authUrl??null:null);a({profileId:n.profileId,active:l,phase:n.phase,authUrl:p,commandHint:n.commandHint??(n.phase==="tty_required"?i?.commandHint??null:null),message:n.message,submittingCode:l?i?.submittingCode??!1:!1,cancelling:l?i?.cancelling??!1:!1}),n.phase==="authenticated"&&!me.has(n.profileId)&&Dt(n.profileId,Z()?.directory)},{signal:r.signal}),je.on("authChanged",t=>{const n=t?.data;n&&(Le(n.profileId,n.auth),n.auth.status==="authenticated"&&!me.has(n.profileId)&&ue.get(n.profileId)?.[0]()?.error&&Ee(n.profileId,Z()?.directory,!0))},{signal:r.signal}),je.on("usageChanged",t=>{const n=t?.data?.profileId,o=t?.data?.live;if(n&&o){const[a,i]=ut(n);(!a()||o.at>=a().at)&&i(o)}!n||!ue.has(n)||re.has(n)||m().getUsage({profileId:n,cachedOnly:!0},T(Z()?.directory)).then(a=>{if(r.signal.aborted||a.error||a.buckets.length===0||re.has(n))return;const i=ue.get(n);!i||a.fetchedAt<(i[0]()?.fetchedAt??0)||i[1](a)}).catch(()=>{})},{signal:r.signal})),queueMicrotask(()=>{ge()});function vt(t){const[n,o]=s.createSignal(""),[a,i]=s.createSignal(null);let l;s.onCleanup(()=>{l!==void 0&&clearTimeout(l)});const p=()=>ze(t.profileId)[0](),g=()=>mt(t.profileId)[0](),c=()=>G(t.profileId)[0](),I=()=>{const f=p()?.status;return f==="unauthenticated"||f==="expired"},y=()=>{const f=c();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:I()||!!(t.showWhenHealthy&&p()?.status==="authenticated")},P=async(f,d)=>{try{await r.system.copy(f),i(d),l!==void 0&&clearTimeout(l),l=setTimeout(()=>{l=void 0,!r.signal.aborted&&a()===d&&i(null)},1800)}catch(h){r.toast.show({title:"Copy failed",description:U(h),variant:"error"})}},L=async()=>{const f=n().trim();if(!f)return;await sr(t.profileId,f,t.directory)&&o("")},k=()=>{const f=c();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||I()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return y()},get children(){var f=Dr();return e.insert(f,e.createComponent(s.Show,{get when(){return c()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return c()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return I()},get fallback(){return e.createComponent(s.Show,{get when(){return c()?.phase==="error"||c()?.phase==="timeout"},get fallback(){return(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),e.insert(R,(()=>{var z=e.memo(()=>!!p()?.accountEmail);return()=>z()?`Signed in as ${p().accountEmail}`:"Signed in to Claude"})()),d})()},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(R,()=>kt(c().phase)),e.insert(w,e.createComponent(s.Show,{get when(){return c()?.message},get children(){var z=$t();return e.insert(z,()=>c().message),z}}),null),d})(),(()=>{var d=Ne();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Try again"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>lr(t.profileId),children:"Dismiss"}),null),d})()]}})},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>p()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(w,e.createComponent(s.Show,{get when(){return c()?.message??p()?.message},children:z=>(()=>{var O=$t();return e.insert(O,z),O})()}),null),d})(),(()=>{var d=Ne();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),d})()]}})},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>c()?.message??"Interactive terminal required. Run this command to sign in:"),d})(),e.createComponent(s.Show,{get when(){return c()?.commandHint},children:d=>(()=>{var h=Ar(),w=h.firstChild;return e.insert(w,d),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="cmd"?"check-small":"copy"},onClick:()=>{P(d(),"cmd")},get children(){return a()==="cmd"?"Copied":"Copy"}}),null),h})()}),(()=>{var d=Ne();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Retry"}),null),d})()]}})},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(r.ui.Loader,{size:"small"})),e.insert(R,()=>kt(c().phase)),e.insert(w,e.createComponent(s.Show,{get when(){return e.memo(()=>!!c()?.message)()&&c().message!==kt(c().phase)},get children(){var z=$t();return e.insert(z,()=>c().message),z}}),null),d})(),e.createComponent(s.Show,{get when(){return c()?.authUrl},children:d=>(()=>{var h=Ne();return e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>r.system.openExternal(d()),children:"Open link"}),null),e.insert(h,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",get icon(){return a()==="url"?"check-small":"copy"},onClick:()=>{P(d(),"url")},get children(){return a()==="url"?"Copied":"Copy"}}),null),h})()}),e.createComponent(s.Show,{get when(){return c()?.phase==="awaiting_code"},get children(){var d=Ir();return e.insert(d,e.createComponent(r.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return n()},onInput:o,onSubmit:()=>{L()},get disabled(){return c()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"contrast",get busy(){return c()?.submittingCode},get disabled(){return!n().trim()},onClick:()=>{L()},children:"Submit"}),null),d}}),(()=>{var d=Ne();return e.insert(d,e.createComponent(r.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return c()?.cancelling},onClick:()=>{At(t.profileId,t.directory)},children:"Cancel"})),d})()]}})),e.effect(d=>{var h=k(),w=I()||c()?.phase==="error"?"alert":void 0;return h!==d.e&&e.setAttribute(f,"data-tone",d.e=h),w!==d.t&&e.setAttribute(f,"role",d.t=w),d},{e:void 0,t:void 0}),f}})}function cr(t,n){$(o=>{const[a,i]=s.createSignal(!1),[l,p]=s.createSignal(!1),[g,c]=s.createSignal(null),I=async()=>{if(!l()){c(null),p(!0);try{const y=await m().removeProfile({profileId:t.id,deleteConfigDir:a()},T(n));X(y.profiles),Ye(y.profiles),It(y.removedId),await Xe(n),r.screen.current()?.composer.model()?.providerID===y.removedId&&y.profiles.length>0&&await ht(y.profiles[0].id,n),r.toast.show({title:`Removed ${t.name}`,description:y.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(y){c(U(y))}finally{p(!1)}}};return e.createComponent(r.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var y=at();return e.insert(y,e.createComponent(r.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return l()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(y,e.createComponent(r.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return l()},onClick:()=>{I()},children:"Remove profile"}),null),y})()},get children(){var y=qr(),P=y.firstChild,L=P.nextSibling;return e.insert(P,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(L,e.createComponent(r.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return a()},onChange:i,get disabled(){return l()}})),e.insert(y,e.createComponent(s.Show,{get when(){return a()},get children(){var k=Mr(),f=k.firstChild,d=f.nextSibling,h=d.firstChild,w=h.nextSibling;return e.insert(f,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(w,()=>t.configDir),k}}),null),e.insert(y,e.createComponent(s.Show,{get when(){return g()},children:k=>(()=>{var f=Qt(),d=f.firstChild,h=d.nextSibling;return e.insert(d,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(h,k),f})()}),null),y}})})}function bt(t){const o=Z()?.directory;ge(o),$(a=>{const i=t?.trim()??"",[l,p]=s.createSignal(i),[g,c]=s.createSignal(i?Zt(i):""),[I,y]=s.createSignal(!1),[P,L]=s.createSignal(""),[k,f]=s.createSignal(!0),[d,h]=s.createSignal(!0),[w,R]=s.createSignal(!1),[z,O]=s.createSignal(null),[N,Be]=s.createSignal(null),[E,J]=s.createSignal(!1),ke=s.createMemo(()=>{const C=new Set,b=new Set((A()??[]).map(x=>x.id)),_=o?{directory:o}:r.sessions.current()?.location;for(const x of gt()){const Q=x.data.location.provider.list(_)??[];for(const V of Q)b.has(V.id)||C.add(V.id)}return C}),ee=s.createMemo(()=>{const C=g().trim(),b=l().trim().length>0;return!C&&!b&&!I()?null:er(C,A()??[],ke())}),fe=s.createMemo(()=>{const C=P().trim();return C||tr(g(),A()??[],r.desktop?.os)}),he=()=>!w()&&l().trim().length>0&&er(g(),A()??[],ke())===null;s.createEffect(()=>{if(!E())return;const C=N();if(!C)return;const b=G(C.id)[0]();b&&!b.active&&b.phase==="authenticated"&&(J(!1),a.close())});const _e=C=>{p(C),O(null),I()||c(Zt(C))},ve=C=>{y(!0),c(C.toLowerCase()),O(null)},Pe=async()=>{if(r.desktop)try{const b=(await r.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];b&&(L(b),O(null))}catch(C){O(U(C))}},ie=async()=>{if(!he())return;const C=l().trim(),b=g().trim(),_=P().trim();O(null),R(!0);try{const x=await m().addProfile({name:C,id:b,..._?{configDir:_}:{}},T(o));X(x.profiles),Ye(x.profiles),Le(x.profile.id,x.auth),await Xe(o),d()&&await ht(x.profile.id,o),r.toast.show({title:`Added ${x.profile.name}`,description:x.profile.configDir,variant:"success"}),k()&&x.auth.status!=="authenticated"?(Be(x.profile),J(!0),Re(x.profile.id,o)):a.close()}catch(x){O(U(x))}finally{R(!1)}};return e.createComponent(r.ui.Dialog,{get title(){return e.memo(()=>!!N())()?`Sign in to ${N().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!N())()?`Profile "${N().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!N()},get fallback(){return(()=>{var C=at();return e.insert(C,e.createComponent(r.ui.Button,{variant:"neutral",get onClick(){return a.close},get children(){return(()=>{const b=N()?.id;return b&&G(b)[0]()?.active?"Skip for now":"Done"})()}})),C})()},get children(){var C=at();return e.insert(C,e.createComponent(r.ui.Button,{variant:"neutral",get disabled(){return w()},get onClick(){return a.close},children:"Cancel"}),null),e.insert(C,e.createComponent(r.ui.Button,{variant:"contrast",icon:"plus",get busy(){return w()},get disabled(){return!he()},onClick:()=>{ie()},children:"Add profile"}),null),C}})},get children(){var C=Vt();return e.insert(C,e.createComponent(s.Show,{get when(){return N()},get fallback(){return[(()=>{var b=zr();return b.firstChild,e.insert(b,e.createComponent(r.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return l()},onInput:_e,onSubmit:()=>{ie()},get disabled(){return w()},autofocus:!0}),null),b})(),(()=>{var b=Lr();return b.firstChild,e.insert(b,e.createComponent(r.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:ve,onSubmit:()=>{ie()},get disabled(){return w()},get invalid(){return!!ee()}}),null),e.insert(b,e.createComponent(s.Show,{get when(){return ee()},get fallback(){return jr()},children:_=>(()=>{var x=Br();return e.insert(x,_),x})()}),null),b})(),(()=>{var b=Er(),_=b.firstChild,x=_.nextSibling,Q=x.firstChild,V=x.nextSibling,tt=V.firstChild,rt=tt.nextSibling;return e.insert(Q,e.createComponent(r.ui.TextInput,{label:"Config Folder",get placeholder(){return tr(g(),A()??[],r.desktop?.os)},get value(){return P()},onInput:u=>{L(u),O(null)},get disabled(){return w()}})),e.insert(x,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return w()},onClick:()=>{Pe()},children:"Browse"})}}),null),e.insert(rt,fe),b})(),(()=>{var b=Rr();return e.insert(b,e.createComponent(r.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return k()},onChange:f,get disabled(){return w()}}),null),e.insert(b,e.createComponent(r.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return d()},onChange:h,get disabled(){return w()}}),null),b})(),e.createComponent(s.Show,{get when(){return z()},children:b=>(()=>{var _=Qt(),x=_.firstChild,Q=x.nextSibling;return e.insert(x,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(Q,b),_})()})]},children:b=>[(()=>{var _=Tr(),x=_.firstChild,Q=x.firstChild,V=Q.nextSibling;return e.insert(Q,()=>b().name),e.insert(V,()=>b().id),_})(),(()=>{var _=Or();return e.insert(_,()=>b().configDir),_})(),e.createComponent(vt,{get profileId(){return b().id},directory:o,showWhenHealthy:!0})]})),C}})})}function qt(){const n=Z()?.directory;$(o=>{const[a,i]=s.createSignal(!1),[l,p]=s.createSignal(null),g=async P=>{i(!0);try{await ge(n,!0),await xe(void 0,n,P)}finally{i(!1)}};queueMicrotask(()=>{g(!1)});const c=()=>r.screen.current()?.composer.model()?.providerID,I=async P=>{if(!l()){p(P);try{await ht(P,n)||r.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{p(null)}}},y=async P=>{if(r.desktop)try{await r.desktop.reveal(P)||r.toast.show({title:"Profile folder does not exist on disk yet",description:P,variant:"default"})}catch(L){r.toast.show({title:"Could not reveal folder",description:U(L),variant:"error"})}};return e.createComponent(r.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var P=at();return e.insert(P,e.createComponent(r.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return a()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(P,e.createComponent(r.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),bt()},children:"Add profile"}),null),e.insert(P,e.createComponent(r.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),P})()},get children(){var P=Vt();return e.insert(P,e.createComponent(s.Show,{get when(){return A()!==void 0},get fallback(){return(()=>{var L=Nr(),k=L.firstChild;return e.insert(L,e.createComponent(r.ui.Loader,{size:"small"}),k),L})()},get children(){return e.createComponent(s.Show,{get when(){return(A()??[]).length>0},get fallback(){return Ur()},get children(){var L=Fr();return e.insert(L,e.createComponent(s.For,{get each(){return(A()??[]).map(k=>k.id)},children:k=>{const f=()=>ft(k),d=()=>ze(k)[0]()??f()?.auth,h=()=>G(k)[0](),w=()=>gn(d()?.status),R=()=>fn(f()?.source),z=()=>c()===k,O=()=>f()?.source==="config",N=()=>O()||f()?.removable===!1,Be=()=>{const E=h();return E?E.active||E.phase==="tty_required"||E.phase==="error"||E.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:E=>(()=>{var J=Wr(),ke=J.firstChild,ee=ke.firstChild,fe=ee.firstChild,he=fe.firstChild,_e=he.nextSibling,ve=_e.nextSibling,Pe=ve.nextSibling,ie=fe.nextSibling,C=ie.firstChild,b=ee.nextSibling;return e.insert(he,()=>E().name),e.insert(_e,()=>E().id),e.insert(ve,()=>w().label),e.insert(fe,e.createComponent(s.Show,{get when(){return R()},children:_=>(()=>{var x=Kt();return e.insert(x,_),x})()}),Pe),e.insert(Pe,()=>rr(E().autoCompactWindow)),e.insert(ee,e.createComponent(s.Show,{get when(){return d()?.accountEmail||d()?.subscriptionType},get children(){var _=Gt();return e.insert(_,()=>[d()?.accountEmail,d()?.subscriptionType].filter(Boolean).join(" · ")),_}}),ie),e.insert(C,()=>E().configDir),e.insert(ie,e.createComponent(s.Show,{get when(){return r.desktop},get children(){return e.createComponent(r.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(r.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${E().name}`},size:"small",variant:"ghost-muted",onClick:()=>{y(E().configDir)}})}})}}),null),e.insert(b,e.createComponent(r.ui.Button,{size:"small",get variant(){return z()?"neutral":"contrast"},get icon(){return z()?"check-small":void 0},get busy(){return l()===E().id},get disabled(){return z()||!r.screen.current()},onClick:()=>{I(E().id)},get children(){return z()?"In use":"Use"}}),null),e.insert(b,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!h()?.active},onClick:()=>{Re(E().id,n)},get children(){return d()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(b,e.createComponent(r.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return N()},onClick:()=>cr(E(),n),children:"Remove"}),null),e.insert(J,e.createComponent(s.Show,{get when(){return N()},get children(){var _=Gt();return e.insert(_,()=>O()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),_}}),null),e.insert(J,e.createComponent(s.Show,{get when(){return Be()},get children(){return e.createComponent(vt,{get profileId(){return E().id},directory:n})}}),null),e.effect(_=>{var x=z()?"true":"false",Q=w().tone,V=E().configDir;return x!==_.e&&e.setAttribute(J,"data-active",_.e=x),Q!==_.t&&e.setAttribute(ve,"data-tone",_.t=Q),V!==_.a&&e.setAttribute(C,"title",_.a=V),_},{e:void 0,t:void 0,a:void 0}),J})()})}})),L}})}})),P}})})}function dr(t){const n=s.createUniqueId(),[o,a]=s.createSignal(null),[i,l]=s.createSignal(null),[p,g]=s.createSignal(!1),[c,I]=s.createSignal(null),[y,P]=s.createSignal(Date.now());let L=s.untrack(()=>{const u=t.screen.composer.model()?.providerID;return Ze(u)?u:""});const k=()=>{const u=t.screen.composer.model()?.providerID;return Ze(u)?(L=u,u):L},f=()=>t.session.id,d=()=>t.session.directory,h=()=>{const u=k();return u?dt(f(),u)[0]():void 0},w=()=>{const u=k();return u?pt(u)[0]():void 0},R=()=>{const u=k();return u?Pt(u)[0]():!1},z=()=>{const u=k();return u?ze(u)[0]():void 0},O=()=>{const u=k();return u?G(u)[0]():void 0};s.createEffect(()=>{const u=f(),q=k(),F=d();q&&s.untrack(()=>{ge(F),et(u,q,F,!0),xe(q,F,!1),Ee(q,F,!1).then(()=>{r.signal.aborted||P(Date.now())})})});const N=()=>h()?.mode??"auto",Be=()=>xt.find(u=>u.id===N())??xt[1],E=()=>{const u=k();return u?ft(u):void 0},J=()=>{const u=k();return u?K(u,h()):"Claude"},ke=()=>rr(h()?.autoCompactWindow??E()?.autoCompactWindow),ee=()=>{const u=z()?.status;return u==="unauthenticated"||u==="expired"},fe=()=>{const u=h();return u?.busy?"busy":O()?.active||ee()?"warning":u?.lastError?"error":u?.connected?"connected":"idle"},he=()=>{const u=h();return u?.busy?"Running":O()?.active?"Signing in":ee()?"Sign in required":u?.lastError?"Error":u?.connected?"Connected":"Standby"},_e=()=>{const u=E()?.configDir,q=z()?.accountEmail;return`${J()} — ${he()}${q?` · ${q}`:""}${u?` (${u})`:""}`},ve=()=>c()??h()?.lastError??null,Pe=()=>ee()||O()?.active?null:pn(w()?.credentialExpiresAt??z()?.credentialExpiresAt,y()),ie=async u=>{const q=k();if(!q||o()!==null||N()===u)return;const F=f(),se=d();I(null),a(u);const be=ne(F,q),Y=Se(be);try{const te=await m().setMode({sessionID:F,profileId:q,mode:u},T(se));$e(F,q,te,Y)}catch(te){I(U(te))}finally{a(null)}},C=()=>h()?.chrome??!1,b=async u=>{const q=k();if(!q||i()!==null||C()===u)return;const F=f(),se=d();I(null),l(u);const be=ne(F,q),Y=Se(be);try{const te=await m().setChrome({sessionID:F,profileId:q,enabled:u},T(se));$e(F,q,te,Y)}catch(te){I(U(te))}finally{l(null)}},_=async()=>{const u=k();if(!u||p())return;const q=f(),F=d();I(null),g(!0);const se=ne(q,u),be=Se(se);try{const Y=await m().resetSession({sessionID:q,profileId:u},T(F));$e(q,u,Y,be),r.toast.show({title:`${K(u,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){I(U(Y))}finally{g(!1)}},x=()=>{const u=k();!u||R()||Ee(u,d(),!0).then(()=>{r.signal.aborted||P(Date.now())})},Q=`${n}-mode`,V=`${n}-mode-hint`,tt=`${n}-chrome`,rt=`${n}-chrome-hint`;return(()=>{var u=Hr(),q=u.firstChild,F=q.firstChild,se=F.firstChild,be=se.nextSibling,Y=F.nextSibling,te=Y.firstChild,Te=q.nextSibling,zt=Te.firstChild,pr=zt.firstChild,wt=zt.nextSibling,Lt=wt.nextSibling,Et=Te.nextSibling,Rt=Et.firstChild,mr=Rt.firstChild,Ct=Rt.nextSibling,jt=Ct.nextSibling,Bt=Et.nextSibling,Tt=Bt.firstChild,gr=Tt.firstChild,nt=gr.nextSibling,fr=nt.firstChild,hr=Tt.nextSibling,Ot=Bt.nextSibling,St=Ot.firstChild;return e.insert(be,J),e.insert(Y,e.createComponent(s.Show,{get when(){return z()?.subscriptionType},children:S=>(()=>{var D=Kt();return e.insert(D,S),D})()}),te),e.insert(te,ke),e.insert(u,e.createComponent(s.Show,{get when(){return k()},children:S=>e.createComponent(vt,{get profileId(){return S()},get directory(){return d()}})}),Te),e.insert(u,e.createComponent(s.Show,{get when(){return ve()},children:S=>(()=>{var D=Qr(),B=D.firstChild,M=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(M,S),e.effect(()=>e.setAttribute(D,"title",S())),D})()}),Te),e.insert(u,e.createComponent(s.Show,{get when(){return Pe()},children:S=>(()=>{var D=Vr(),B=D.firstChild,M=B.nextSibling;return e.insert(B,e.createComponent(r.ui.Icon,{name:"warning",size:"small"})),e.insert(M,S),e.effect(()=>e.setAttribute(D,"title",S())),D})()}),Te),e.setAttribute(pr,"id",Q),e.setAttribute(wt,"aria-labelledby",Q),e.insert(wt,e.createComponent(s.For,{each:xt,children:S=>{const D=()=>N()===S.id,B=()=>o()===S.id;return(()=>{var M=Yt(),Ie=M.firstChild;return M.$$click=()=>{ie(S.id)},e.setAttribute(M,"aria-describedby",V),e.insert(Ie,()=>S.label),e.insert(M,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var j=Jt();return e.insert(j,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),j}})}}),null),e.effect(j=>{var ae=D(),le=o()!==null;return ae!==j.e&&e.setAttribute(M,"aria-pressed",j.e=ae),le!==j.t&&(M.disabled=j.t=le),j},{e:void 0,t:void 0}),M})()}})),e.setAttribute(Lt,"id",V),e.insert(Lt,()=>Be().detail),e.setAttribute(mr,"id",tt),e.setAttribute(Ct,"aria-labelledby",tt),e.insert(Ct,e.createComponent(s.For,{each:nn,children:S=>{const D=()=>C()===S.enabled,B=()=>i()===S.enabled;return(()=>{var M=Yt(),Ie=M.firstChild;return M.$$click=()=>{b(S.enabled)},e.setAttribute(M,"aria-describedby",rt),e.insert(Ie,()=>S.label),e.insert(M,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(r.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var j=Jt();return e.insert(j,e.createComponent(r.ui.Icon,{name:"check-small",size:"small"})),j}})}}),null),e.effect(j=>{var ae=D(),le=i()!==null;return ae!==j.e&&e.setAttribute(M,"aria-pressed",j.e=ae),le!==j.t&&(M.disabled=j.t=le),j},{e:void 0,t:void 0}),M})()}})),e.setAttribute(jt,"id",rt),e.insert(jt,()=>C()?"Claude can drive your browser via the Claude in Chrome extension.":"Uses your Claude settings. Turn on to let Claude drive your browser."),nt.$$click=x,e.insert(nt,e.createComponent(s.Show,{get when(){return R()},get fallback(){return e.createComponent(r.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(r.ui.Loader,{size:"small"})}}),fr),e.insert(hr,e.createComponent(s.Show,{get when(){return w()},get fallback(){return(()=>{var S=Xt();return e.insert(S,()=>R()?"Loading quota...":"Click Refresh to load quota."),S})()},children:S=>e.createComponent(s.Show,{get when(){return e.memo(()=>!S().error)()&&S().buckets.length>0},get fallback(){return(()=>{var D=Xt();return e.insert(D,()=>S().error??"No quota data available."),D})()},get children(){return[e.createComponent(s.For,{get each(){return S().buckets},children:D=>{const B=Math.max(0,Math.min(100,Math.round(D.remainingPercent))),M=un(B),Ie=ot(D.resetLabel);return(()=>{var j=Jr(),ae=j.firstChild,le=ae.firstChild,Ft=le.firstChild,vr=ae.nextSibling,Nt=vr.firstChild;return e.insert(le,()=>D.label,Ft),e.insert(Ft,`${B}% left`),e.insert(ae,e.createComponent(s.Show,{when:Ie,get children(){var Ut=Kr();return e.insert(Ut,Ie),Ut}}),null),e.setAttribute(Nt,"data-tone",M),e.setStyleProperty(Nt,"width",`${B}%`),j})()}}),e.createComponent(s.Show,{get when(){return S().activity.length>0},get children(){var D=Gr();return e.insert(D,e.createComponent(s.For,{get each(){return S().activity},children:B=>(()=>{var M=Yr();return e.insert(M,()=>ar(B)),M})()})),D}})]}})})),e.insert(Ot,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return p()},class:"clm-action-btn",onClick:()=>{_()},children:"Reset session"}),St),e.insert(St,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),bt()},children:"Add profile"}),null),e.insert(St,e.createComponent(r.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),qt()},children:"Manage"}),null),e.effect(S=>{var D=_e(),B=fe(),M=R();return D!==S.e&&e.setAttribute(q,"title",S.e=D),B!==S.t&&e.setAttribute(se,"data-state",S.t=B),M!==S.a&&(nt.disabled=S.a=M),S},{e:void 0,t:void 0,a:void 0}),u})()}const ur=t=>{const[n]=s.untrack(()=>ut(t)),[o]=s.untrack(()=>pt(t)),a=n(),i=o();if(i&&!i.error&&i.buckets.length>0&&(!a||i.fetchedAt>=a.at))return{percent:Math.max(...i.buckets.map(l=>l.usedPercent)),lines:i.buckets.map(l=>{const p=ot(l.resetLabel);return`${l.label}: ${Math.round(l.usedPercent)}% used${p?`, ${p}`:""}`})};if(a&&a.windows.length>0)return{percent:Math.max(...a.windows.map(l=>l.usedPercent)),lines:a.windows.map(l=>{const p=dn[l.name]??l.name.replace(/_/g," "),g=l.resetLabel?ot(l.resetLabel):"";return`${p}: ${l.usedPercent}% used${g?`, ${g}`:""}`})}};r.add(ce.ComposerPill,{id:"controls",order:1e3,show(t){const n=t.screen.composer.model()?.providerID;if(!Ze(n))return;const o=t.session.id,a=t.session.directory,[i]=s.untrack(()=>dt(o,n)),[l]=s.untrack(()=>ze(n)),[p]=s.untrack(()=>G(n));or(o,n,a);const g=i(),c=l(),I=p(),y=g?.mode??"auto",P=K(n,g),L=c?.status==="unauthenticated"||c?.status==="expired",k=rn[y];let f,d="Standby";g?.busy?(f="success",d="Running"):I?.active?(f="warning",d="Signing in..."):L?(f="warning",d="Sign in required"):g?.lastError?(f="danger",d="Error"):g?.connected&&(f="success",d="Connected");const h=`${P} — ${d}`,w=ur(n);if(!w)return{icon:"brain",label:k,title:h,tone:f};const R=Math.min(100,Math.max(0,Math.round(w.percent/He)*He)),z=w.percent>=90?"danger":w.percent>=75?"warning":void 0;return{icon:r.icons[`quota${R}`]??"brain",label:k,title:`${h}
${w.lines.join(`
`)}`,tone:z??f}},menu:t=>dr(t)});const yt=async t=>{const n=r.screen.current()?.composer.model()?.providerID;if(Ze(n))return n;const o=await ge(t)??A()??[];if(o.length!==0)return o.length===1?o[0].id:s.runWithOwner(v,()=>r.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(a=>({title:a.name,description:a.configDir,value:a.id}))}))};return r.add(ce.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const n=typeof t=="string"?t.trim():"";bt(n||void 0)}})),r.add(ce.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{qt()}})),r.add(ce.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session to reset",variant:"default"});return}const n=await yt(t.directory);if(!n)return;const o=ne(t.sessionID,n),a=Se(o);try{const i=await m().resetSession({sessionID:t.sessionID,profileId:n},T(t.directory));$e(t.sessionID,n,i,a),r.toast.show({title:`${K(n,i)} session reset`,variant:"success"})}catch(i){r.toast.show({title:"Failed to reset Claude session",description:U(i),variant:"error"})}}})),r.add(ce.Command,()=>({id:"chrome",title:"Claude Multiuser: Toggle Claude in Chrome",section:"session",slash:{name:"claude-chrome"},run:async()=>{const t=Z();if(!t){r.toast.show({title:"No active session",variant:"default"});return}const n=await yt(t.directory);if(!n)return;const o=ne(t.sessionID,n);try{const a=await m().getState({sessionID:t.sessionID,profileId:n},T(t.directory)),i=Se(o),l=await m().setChrome({sessionID:t.sessionID,profileId:n,enabled:!a.chrome},T(t.directory));$e(t.sessionID,n,l,i),r.toast.show({title:`Claude in Chrome ${l.chrome?"on":"off"}`,description:l.chrome?"Make sure the Claude in Chrome extension is installed and connected.":void 0,variant:"success"})}catch(a){r.toast.show({title:"Failed to toggle Claude in Chrome",description:U(a),variant:"error"})}}})),r.add(ce.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=Z(),n=await yt(t?.directory);if(!n){r.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=K(n,void 0),a=r.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const i=await Ee(n,t?.directory,!0);if(!i||r.signal.aborted)return;r.toast.show({title:i.error?`${o} quota error`:`${o} Quota & Resets`,description:mn(i),variant:i.error?"error":"default",duration:1e4})}catch(i){r.toast.show({title:`${o} quota error`,description:U(i),variant:"error"})}finally{a.dismiss()}}})),()=>{for(const t of Mt)try{t()}catch{}for(const t of oe.values())try{t.dismiss()}catch{}oe.clear(),me.clear(),ye.clear(),we.clear(),Ae.clear(),Me.clear(),Qe.clear(),Ve.clear(),Ge.clear(),ue.clear(),st.clear(),re.clear(),Ke.clear(),ct.clear(),qe.clear(),Ce.clear(),pe.clear(),Je.clear()}}});e.delegateEvents(["click"]);exports.default=bn;
