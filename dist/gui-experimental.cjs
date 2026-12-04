"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),s=require("solid-js"),ce=require("@opencode/plugin/gui"),br=require("@opencode/plugin/rpc"),W={anyOf:[{type:"string"},{type:"null"}]},nr={anyOf:[{type:"number"},{type:"null"}]},Wt={type:"object",properties:{at:{type:"number"},windows:{type:"array",items:{type:"object",properties:{name:{type:"string"},usedPercent:{type:"number"},resetsAt:nr,resetLabel:W},required:["name","usedPercent","resetsAt","resetLabel"],additionalProperties:!1}}},required:["at","windows"],additionalProperties:!1},ir={type:"string",enum:["auto","accept-edits","default","plan"]},yr={type:"string",enum:["default","discovered","config","custom"]},wr={type:"string",enum:["authenticated","unauthenticated","expired","unknown"]},We={type:"object",properties:{status:wr,accountEmail:W,subscriptionType:W,credentialExpiresAt:W,checkedAt:nr,message:W},required:["status","accountEmail","subscriptionType","credentialExpiresAt","checkedAt","message"],additionalProperties:!1},Oe={type:"object",properties:{id:{type:"string"},name:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"},source:yr,removable:{type:"boolean"},auth:We},required:["id","name","configDir","autoCompactWindow"],additionalProperties:!1},Cr={type:"string",enum:["starting","awaiting_browser","awaiting_code","tty_required","verifying","authenticated","cancelled","timeout","error"]},Sr={type:"string",enum:["authenticated","cancelled","timeout","tty_required","error"]},$r={type:"object",properties:{profileId:{type:"string"},status:Sr,auth:We,authUrl:W,commandHint:W,message:W},required:["profileId","status","auth","authUrl","commandHint","message"],additionalProperties:!1},Ht={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"}},required:["sessionID","profileId"],additionalProperties:!1},it={type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},profileName:{type:"string"},mode:ir,chrome:{type:"boolean"},busy:{type:"boolean"},connected:{type:"boolean"},claudeSessionId:W,autoCompactWindow:{type:"number"},lastError:W},required:["sessionID","profileId","profileName","mode","chrome","busy","connected","claudeSessionId","autoCompactWindow","lastError"],additionalProperties:!1},xr={type:"object",properties:{id:{type:"string"},label:{type:"string"},usedPercent:{type:"number"},remainingPercent:{type:"number"},resetLabel:{type:"string"}},required:["id","label","usedPercent","remainingPercent","resetLabel"],additionalProperties:!1},kr={type:"object",properties:{window:{type:"string"},requests:{type:"number"},sessions:{type:"number"}},required:["window","requests","sessions"],additionalProperties:!1},_r={type:"object",properties:{profileId:{type:"string"},fetchedAt:{type:"number"},buckets:{type:"array",items:xr},activity:{type:"array",items:kr},credentialExpiresAt:W,error:W},required:["profileId","fetchedAt","buckets","activity","credentialExpiresAt","error"],additionalProperties:!1},Pr=br.Rpc.define({id:"claude-multiuser",methods:{listProfiles:{input:{type:"object",properties:{},additionalProperties:!1},output:{type:"object",properties:{profiles:{type:"array",items:Oe}},required:["profiles"],additionalProperties:!1}},getState:{input:Ht,output:it},setMode:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},mode:ir},required:["sessionID","profileId","mode"],additionalProperties:!1},output:it},setChrome:{input:{type:"object",properties:{sessionID:{type:"string"},profileId:{type:"string"},enabled:{type:"boolean"}},required:["sessionID","profileId","enabled"],additionalProperties:!1},output:it},resetSession:{input:Ht,output:it},getUsage:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"},cachedOnly:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:_r},getLiveQuota:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{live:{anyOf:[Wt,{type:"null"}]}},required:["live"],additionalProperties:!1}},addProfile:{input:{type:"object",properties:{name:{type:"string"},id:{type:"string"},configDir:{type:"string"},autoCompactWindow:{type:"number"}},required:["name"],additionalProperties:!1},output:{type:"object",properties:{profile:Oe,profiles:{type:"array",items:Oe},auth:We},required:["profile","profiles","auth"],additionalProperties:!1}},removeProfile:{input:{type:"object",properties:{profileId:{type:"string"},deleteConfigDir:{type:"boolean"},logout:{type:"boolean"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{removedId:{type:"string"},deletedConfigDir:{type:"boolean"},profiles:{type:"array",items:Oe}},required:["removedId","deletedConfigDir","profiles"],additionalProperties:!1}},getAuthStatus:{input:{type:"object",properties:{profileId:{type:"string"},force:{type:"boolean"}},additionalProperties:!1},output:{type:"object",properties:{statuses:{type:"array",items:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}}},required:["statuses"],additionalProperties:!1}},loginProfile:{input:{type:"object",properties:{profileId:{type:"string"},email:{type:"string"},sso:{type:"boolean"},noBrowser:{type:"boolean"},timeoutMs:{type:"number"}},required:["profileId"],additionalProperties:!1},output:$r},submitLoginCode:{input:{type:"object",properties:{profileId:{type:"string"},code:{type:"string"}},required:["profileId","code"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},submitted:{type:"boolean"}},required:["profileId","submitted"],additionalProperties:!1}},cancelLogin:{input:{type:"object",properties:{profileId:{type:"string"}},required:["profileId"],additionalProperties:!1},output:{type:"object",properties:{profileId:{type:"string"},cancelled:{type:"boolean"}},required:["profileId","cancelled"],additionalProperties:!1}}},events:{profilesChanged:{schema:{type:"object",properties:{profiles:{type:"array",items:Oe},reason:{type:"string",enum:["added","removed","updated"]},profileId:{type:"string"}},required:["profiles","reason","profileId"],additionalProperties:!1}},loginProgress:{schema:{type:"object",properties:{profileId:{type:"string"},phase:Cr,authUrl:W,commandHint:W,message:W},required:["profileId","phase","authUrl","commandHint","message"],additionalProperties:!1}},authChanged:{schema:{type:"object",properties:{profileId:{type:"string"},auth:We},required:["profileId","auth"],additionalProperties:!1}},usageChanged:{schema:{type:"object",properties:{profileId:{type:"string"},live:Wt},required:["profileId"],additionalProperties:!1}}}});var $t=e.template("<p class=clm-auth-sub>"),Fe=e.template("<div class=clm-auth-head><span class=clm-alert-icon aria-hidden=true></span><div class=clm-auth-msg><div>"),Ir=e.template("<div class=clm-code-row>"),Ne=e.template("<div class=clm-auth-actions>"),Dr=e.template("<div class=clm-auth-box>"),Ar=e.template("<div class=clm-cmd-box><code class=clm-cmd-text>"),Mr=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>Permanent deletion: all credentials, session history, and settings inside <span class=clm-mono></span> will be permanently deleted and cannot be undone."),qr=e.template("<div class=clm-dlg><p class=clm-hint></p><div class=clm-switch-group>"),at=e.template("<div class=clm-dlg-footer>"),Qt=e.template("<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><div class=clm-alert-body>"),Vt=e.template("<div class=clm-dlg>"),zr=e.template("<div class=clm-field><span class=clm-field-label>Display Name"),Lr=e.template("<div class=clm-field><span class=clm-field-label>Profile ID"),Er=e.template("<div class=clm-field><span class=clm-field-label>Config Folder</span><div class=clm-field-row><div class=clm-field-grow></div></div><p class=clm-field-hint>Folder: <span class=clm-mono>"),Rr=e.template("<div class=clm-switch-group>"),jr=e.template("<p class=clm-field-hint>Used as the provider ID in OpenCode (auto-generated from Display Name)."),Br=e.template("<p class=clm-field-error>"),Tr=e.template('<div class=clm-status><div class=clm-status-main><span class=clm-profile-name></span><span class="clm-chip clm-mono">'),Or=e.template('<p class="clm-field-hint clm-mono">'),Fr=e.template("<div class=clm-profile-list>"),Nr=e.template("<div class=clm-loading-row><span>Loading Claude profiles..."),Ur=e.template("<p class=clm-hint>No Claude profiles configured yet. Click Add profile to create one."),Gt=e.template("<p class=clm-field-hint>"),Wr=e.template('<div class=clm-profile-card><div class=clm-profile-top><div class=clm-profile-ident><div class=clm-profile-title-row><span class=clm-profile-name></span><span class="clm-chip clm-mono"></span><span class=clm-badge></span><span class=clm-chip></span></div><div class=clm-profile-dir-row><span class=clm-profile-dir></span></div></div><div class=clm-profile-actions>'),Kt=e.template("<span class=clm-chip>"),Hr=e.template("<div class=clm-pop><div class=clm-status><div class=clm-status-main><span class=clm-dot aria-hidden=true></span><span class=clm-status-text></span></div><div class=clm-meta-chips><span class=clm-chip></span></div></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Approval mode</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Claude in Chrome</span></div><div role=group class=clm-mode-grid></div><p class=clm-hint></p></div><div class=clm-sec><div class=clm-sec-head><span class=clm-sec-title>Quota &amp; resets</span><button type=button class=clm-usage-refresh><span>Refresh</span></button></div><div class=clm-usage-card></div></div><div class=clm-actions><div class=clm-actions-row>"),Qr=e.template('<div role=alert class=clm-alert><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Vr=e.template('<div role=alert class=clm-alert data-tone=warning><span class=clm-alert-icon aria-hidden=true></span><span class="clm-alert-body clm-alert-clamp">'),Jt=e.template("<span class=clm-check-icon aria-hidden=true>"),Yt=e.template("<button type=button class=clm-seg-btn><span>"),Xt=e.template("<p class=clm-hint>"),Gr=e.template("<div class=clm-usage-footer>"),Kr=e.template("<span class=clm-usage-reset>"),Jr=e.template("<div class=clm-usage-bucket><div class=clm-usage-row><span class=clm-usage-label><span class=clm-usage-pct></span></span></div><div class=clm-usage-track><div class=clm-usage-fill>"),Yr=e.template("<span>");const Ue=1e4,Xr=4e5,Zr=10080*60*1e3,en=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,tn=new Set(["claude","claude-agent","anthropic","openai","google","opencode","copilot","github-copilot","bedrock","vertex","azure","openrouter","groq","deepseek","xai","mistral","cohere","perplexity","together","fireworks","ollama"]),rn={auto:"Auto","accept-edits":"Accept edits",default:"Ask",plan:"Plan"},xt=[{id:"auto",label:"Auto",detail:"Approves edits and shell commands automatically."},{id:"accept-edits",label:"Accept edits",detail:"Approves file edits; prompts before shell commands."},{id:"default",label:"Ask",detail:"Prompts before file edits and shell commands."},{id:"plan",label:"Plan",detail:"Creates a plan before executing changes."}],nn=[{enabled:!1,label:"Off"},{enabled:!0,label:"On"}];function U(n){if(n instanceof Error)return n.message;if(typeof n=="string")return n;if(n&&typeof n=="object"){const v=n.message;if(typeof v=="string"&&v.trim().length>0)return v}try{const v=JSON.stringify(n);return v===void 0?String(n):v}catch{return String(n)}}function an(n){return!!(n&&n.startsWith("claude")&&n!=="claude-agent")}function on(n){const v=/^claude(\d+)$/.exec(n);return v?`Claude ${v[1]}`:n==="claude"?"Claude":n}function Zt(n){const $=n.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(Boolean);if($.length===0)return"";let p;return $[0]==="claude"?$.length===1?p="claude":$.length===2&&/^\d+$/.test($[1])?p=`claude${$[1]}`:p=$.join("-"):$[0].startsWith("claude")?p=$.join("-"):p=`claude-${$.join("-")}`,p.slice(0,48).replace(/-+$/,"")}function er(n,v,$){const p=n.trim();return p?p==="claude"||p==="claude-agent"?`ID "${p}" is reserved so the built-in Claude Agent remains untouched.`:v.some(A=>A.id===p)?`A Claude profile with ID "${p}" already exists.`:tn.has(p)||$.has(p)?`ID "${p}" conflicts with a built-in OpenCode provider.`:p.length<2||p.length>48?"Profile ID must be between 2 and 48 characters.":en.test(p)?null:"Use lowercase letters, numbers, and single hyphens (start with a letter).":"Profile ID is required."}function tr(n,v,$){const p=n.trim()||"claude-custom",A=p.startsWith("claude")?`.${p}`:`.claude-${p}`;for(const X of v){const H=/^(.*?)([\\/])\.claude[^\\/]*$/i.exec(X.configDir);if(H&&H[1])return`${H[1]}${H[2]}${A}`}return $==="windows"?`~\\${A}`:`~/${A}`}function rr(n){const v=typeof n=="number"&&Number.isFinite(n)&&n>0?n:Xr;return v>=1e3?`${Math.round(v/1e3)}k`:String(v)}function sn(n){const v=n.trim().replace(/^resets\s+/i,"");if(!v)return"";let $="";try{$=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}if($){const p=` (${$})`;if(v.toLowerCase().endsWith(p.toLowerCase()))return v.slice(0,-p.length).trim()}return v}function ot(n){const v=sn(n);return v?`resets ${v}`:""}const He=5;function ln(n){const v='<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/>';if(n<=0)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}</svg>`;if(n>=100)return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}<circle cx="8" cy="8" r="4.75" fill="currentColor"/></svg>`;const $=2.375,p=2*Math.PI*$,A=(n/100*p).toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${v}<circle cx="8" cy="8" r="${$}" fill="none" stroke="currentColor" stroke-width="${2*$}" stroke-dasharray="${A} ${p.toFixed(3)}" transform="rotate(-90 8 8)"/></svg>`}const cn=Object.fromEntries(Array.from({length:100/He+1},(n,v)=>[`quota${v*He}`,ln(v*He)])),dn={five_hour:"Current session",seven_day:"Current week (all models)",seven_day_opus:"Current week (Opus)",seven_day_sonnet:"Current week (Sonnet)"};function un(n){return n<=15?"low":n<=40?"warn":"ok"}function ar(n){const v=n.requests.toLocaleString("en-US"),$=n.sessions.toLocaleString("en-US"),p=n.sessions===1?"session":"sessions";return`${n.window}: ${v} req · ${$} ${p}`}function pn(n,v){if(!n)return null;const $=Date.parse(n);if(!Number.isFinite($))return null;const p=$-v;if(p>Zr)return null;if(p<=0)return"Claude credentials expired. Sign in again to continue.";const A=Math.max(1,Math.ceil(p/6e4)),X=Math.floor(A/1440),H=Math.ceil(A/60),de=X>=1?`${X} ${X===1?"day":"days"}`:H>=1?`${H} ${H===1?"hour":"hours"}`:`${A}m`,De=new Date($).toLocaleDateString([],{month:"short",day:"numeric"});return`Credentials expire in ${de} (${De}).`}function mn(n){if(n.error)return n.error;const v=n.buckets.map($=>{const p=Math.max(0,Math.min(100,Math.round($.remainingPercent))),A=ot($.resetLabel);return`${$.label}: ${p}% left${A?` · ${A}`:""}`});return n.activity.length>0&&v.push(n.activity.map(ar).join(" · ")),v.length>0?v.join(`
`):"No quota data available."}function gn(n){switch(n){case"authenticated":return{label:"Signed in",tone:"ok"};case"unauthenticated":return{label:"Not signed in",tone:"warn"};case"expired":return{label:"Expired",tone:"bad"};default:return{label:"Unknown",tone:"muted"}}}function fn(n){switch(n){case"default":return"Default";case"discovered":return"Discovered";case"config":return"opencode.jsonc";case"custom":return"Custom";default:return null}}function hn(n){return n==="starting"||n==="awaiting_browser"||n==="awaiting_code"||n==="verifying"}function kt(n){switch(n){case"starting":return"Starting Claude sign-in...";case"awaiting_browser":return"Complete sign-in in your browser...";case"awaiting_code":return"Paste the verification code from your browser:";case"tty_required":return"Terminal required to sign in on this environment.";case"verifying":return"Verifying Claude credentials...";case"authenticated":return"Signed in to Claude.";case"cancelled":return"Sign-in cancelled.";case"timeout":return"Sign-in timed out.";case"error":return"Sign-in failed."}}const vn=`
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
`,bn=ce.Plugin.define({icons:cn,setup(n){n.add(ce.Style,vn);const v=s.getOwner(),$=(t,r)=>s.runWithOwner(v,()=>n.dialogs.open(t,r)),p=()=>n.client.rpc(Pr),[A,X]=s.createSignal(void 0);let H=null,de=0,De=0;const ye=new Map,we=new Set,Ae=new Set,Me=new Map,Qe=new Map,Ve=new Map,Ge=new Map,ue=new Map,st=new Map,_t=new Map,lt=new Set,re=new Map,Ke=new Map,ct=new Map,qe=new Set,Ce=new Set,pe=new Map,Je=new Map,me=new Map,oe=new Map,ne=(t,r)=>`${t}\0${r}`,Se=t=>{const r=(Qe.get(t)??0)+1;return Qe.set(t,r),r},dt=(t,r)=>{const o=ne(t,r);let i=ye.get(o);return i||(i=s.createSignal(void 0),ye.set(o,i)),i},ut=t=>{let r=_t.get(t);return r||(r=s.createSignal(void 0),_t.set(t,r)),r},pt=t=>{let r=ue.get(t);return r||(r=s.createSignal(void 0),ue.set(t,r)),r},Pt=t=>{let r=st.get(t);return r||(r=s.createSignal(!1),st.set(t,r)),r},ze=t=>{let r=Ke.get(t);return r||(r=s.createSignal(void 0),Ke.set(t,r)),r},mt=t=>{let r=ct.get(t);return r||(r=s.createSignal(!1),ct.set(t,r)),r},G=t=>{let r=Je.get(t);return r||(r=s.createSignal(void 0),Je.set(t,r)),r},Le=(t,r)=>{const[,o]=ze(t);qe.add(t),pe.delete(t),o(r)},Ye=t=>{for(const r of t)r.auth&&Le(r.id,r.auth)},It=t=>{qe.delete(t),pe.delete(t),Ke.get(t)?.[1](void 0),Je.get(t)?.[1](void 0),ue.get(t)?.[1](void 0),oe.get(t)?.dismiss(),oe.delete(t);const r=`\0${t}`;for(const o of we)o.endsWith(r)&&we.delete(o);for(const o of ye.keys())o.endsWith(r)&&ye.get(o)?.[1](void 0)},T=t=>({...t?{location:{directory:t}}:{},signal:n.signal}),Z=()=>{const t=n.sessions.current();if(!t)return;const r=t.directory??t.location?.directory;return{sessionID:t.id,directory:r}},gt=()=>{const t=new Set,r=[],o=n.sessions.current()?.server;o&&(t.add(o.id),r.push(o));for(const i of n.servers.list()){if(t.has(i))continue;const a=n.servers.get(i);a?.builtin&&(t.add(i),r.push(a))}if(r.length===0)for(const i of n.servers.list()){const a=n.servers.get(i);if(a){r.push(a);break}}return r},Xe=async t=>{const r=gt(),o=n.sessions.current()?.location,i=[];t&&i.push({directory:t}),o&&o.directory!==t&&i.push(o),i.length===0&&i.push(void 0),await Promise.all(r.flatMap(a=>i.map(async c=>{try{a.data.location.provider.invalidate(c),a.data.location.model.invalidate(c),await Promise.all([a.data.location.provider.sync(c),a.data.location.model.sync(c)])}catch{}})))},ge=(t,r=!1)=>{const o=s.untrack(A);if(!r&&o!==void 0)return Promise.resolve(o);if(n.signal.aborted)return Promise.resolve(void 0);if(!r&&H)return H;if(!r&&de>0&&Date.now()-de<Ue)return Promise.resolve(void 0);const i=++De,a=p().listProfiles({},T(t)).then(c=>n.signal.aborted||i!==De?s.untrack(A):(de=0,X(c.profiles),Ye(c.profiles),c.profiles)).catch(()=>{i===De&&(de=Date.now())}).finally(()=>{H===a&&(H=null)});return H=a,a},Ze=t=>{if(!t)return!1;const r=A();return r===void 0?an(t):r.some(o=>o.id===t)},ft=t=>A()?.find(r=>r.id===t),K=(t,r)=>{if(r?.profileName)return r.profileName;const o=ft(t);return o?.name?o.name:on(t)},$e=(t,r,o,i)=>{const a=ne(t,r);if(i!==void 0){const m=Ve.get(a)??0;if(i<m)return;Ve.set(a,i)}else Ve.set(a,Qe.get(a)??0);const[,c]=dt(t,r);we.add(a),Me.delete(a),c(o)},et=(t,r,o,i=!1)=>{if(!t||!r||n.signal.aborted)return Promise.resolve();const a=ne(t,r);if(!i){if(we.has(a)||Ae.has(a))return Promise.resolve();const g=Me.get(a);if(g!==void 0&&Date.now()-g<Ue)return Promise.resolve()}const c=Se(a);Ae.add(a);const m=p().getState({sessionID:t,profileId:r},T(o)).then(g=>{n.signal.aborted||$e(t,r,g,c)}).catch(()=>{Me.set(a,Date.now())}).finally(()=>{Ae.delete(a)});return Ge.set(a,m),m.finally(()=>{Ge.get(a)===m&&Ge.delete(a)}),m},xe=(t,r,o=!1)=>{if(n.signal.aborted)return Promise.resolve(void 0);const i=t??"*";if(!o){if(t&&qe.has(t)||Ce.has(i))return Promise.resolve(void 0);const a=pe.get(i);if(a!==void 0&&Date.now()-a<Ue)return Promise.resolve(void 0)}return Ce.add(i),t&&mt(t)[1](!0),p().getAuthStatus({...t?{profileId:t}:{},...o?{force:!0}:{}},T(r)).then(a=>{if(!n.signal.aborted){pe.delete(i);for(const c of a.statuses)Le(c.profileId,c.auth);return a}}).catch(()=>{pe.set(i,Date.now())}).finally(()=>{Ce.delete(i),t&&mt(t)[1](!1)})},or=(t,r,o)=>{if(!t||!r)return;const i=ne(t,r),a=!we.has(i)&&!Ae.has(i)&&(()=>{const m=Me.get(i);return m===void 0||Date.now()-m>=Ue})(),c=!qe.has(r)&&!Ce.has(r)&&!Ce.has("*")&&(()=>{const m=pe.get(r);return m===void 0||Date.now()-m>=Ue})();lt.has(r)||(lt.add(r),queueMicrotask(()=>{p().getLiveQuota({profileId:r},T(o)).then(m=>{const[g,l]=ut(r);m.live&&(!g()||m.live.at>g().at)&&l(m.live)}).catch(()=>lt.delete(r))})),!(!a&&!c)&&queueMicrotask(()=>{s.untrack(()=>{ge(o),a&&et(t,r,o,!1),c&&xe(r,o,!1)})})},Ee=(t,r,o=!1)=>{if(!t||n.signal.aborted)return Promise.resolve(void 0);const i=re.get(t);if(i&&!o)return i;const[,a]=pt(t),[,c]=Pt(t);c(!0);const m=p().getUsage({profileId:t,force:o},T(r)).then(g=>{if(!n.signal.aborted)return re.get(t)===m&&a(g),g}).catch(g=>{if(n.signal.aborted)return;const l={profileId:t,fetchedAt:Date.now(),buckets:[],activity:[],credentialExpiresAt:null,error:U(g)};return re.get(t)===m&&a(l),l}).finally(()=>{re.get(t)===m&&(re.delete(t),c(!1))});return re.set(t,m),m},Dt=async(t,r)=>{const o=Z(),i=r??o?.directory,a=[xe(t,i,!0),ge(i,!0),Ee(t,i,!0)],c=new Set;o&&(c.add(o.sessionID),a.push(et(o.sessionID,t,i,!0)));const m=`\0${t}`;for(const g of ye.keys()){if(!g.endsWith(m))continue;const l=g.slice(0,-m.length);!l||c.has(l)||(c.add(l),a.push(et(l,t,i,!0)))}await Promise.all(a)},ht=async(t,r)=>{const o=n.screen.current();if(!o)return!1;const i=()=>{const a=o.composer.model(),c=n.sessions.current()?.server??gt()[0],m=r?{directory:r}:n.sessions.current()?.location,l=(c?.data.location.model.list(m)??[]).filter(y=>y.providerID===t),I=[];a?.modelID&&l.some(y=>(y.modelID??y.id)===a.modelID)&&I.push(a.modelID);for(const y of l){const P=y.modelID??y.id;P&&!I.includes(P)&&I.push(P)}for(const y of["claude-opus-5-5","claude-sonnet-5-5"])I.includes(y)||I.push(y);for(const y of I)if(o.composer.setModel({providerID:t,modelID:y}))return!0;return!1};return i()?!0:(await Xe(r),i())},At=async(t,r)=>{const[o,i]=G(t),a=s.untrack(o);a&&i({...a,cancelling:!0});try{await p().cancelLogin({profileId:t},T(r))}catch(c){n.toast.show({title:"Failed to cancel sign-in",description:U(c),variant:"error"})}finally{const c=s.untrack(o);c&&c.cancelling&&i({...c,cancelling:!1})}},sr=async(t,r,o)=>{const i=r.trim();if(!i)return!1;const[a,c]=G(t),m=s.untrack(a);m&&c({...m,submittingCode:!0});try{const g=await p().submitLoginCode({profileId:t,code:i},T(o));if(!g.submitted){const l=s.untrack(a);l&&c({...l,submittingCode:!1,message:"Code was not accepted. Check the code or try again."})}return g.submitted}catch(g){const l=s.untrack(a);return l&&c({...l,submittingCode:!1,message:U(g)}),!1}finally{const g=s.untrack(a);g&&g.submittingCode&&c({...g,submittingCode:!1})}},lr=t=>{const[r,o]=G(t),i=s.untrack(r);i&&!i.active&&o(void 0)},Re=(t,r,o)=>{if(n.signal.aborted)return Promise.resolve(void 0);const i=me.get(t);if(i)return i;const a=K(t,void 0),[,c]=G(t);c({profileId:t,active:!0,phase:"starting",authUrl:null,commandHint:null,message:"Starting Claude sign-in...",submittingCode:!1,cancelling:!1}),oe.get(t)?.dismiss();const m=n.toast.show({title:`Signing in to ${a}...`,description:"Complete authentication in your browser.",variant:"loading",persistent:!0,actions:[{label:"Cancel",run:()=>{At(t,r)}}]});oe.set(t,m);const g=p().loginProfile({profileId:t},T(r)).then(async l=>{if(!n.signal.aborted){if(Le(l.profileId,l.auth),c({profileId:l.profileId,active:!1,phase:l.status,authUrl:l.authUrl,commandHint:l.commandHint,message:l.message,submittingCode:!1,cancelling:!1}),l.status==="authenticated"){if(await Dt(l.profileId,r),n.signal.aborted)return l;n.toast.show({title:`${K(l.profileId,void 0)} signed in`,description:l.auth.accountEmail?`Signed in as ${l.auth.accountEmail}`:"Claude authentication verified.",variant:"success"})}else l.status==="cancelled"?n.toast.show({title:`${K(l.profileId,void 0)} sign-in cancelled`,variant:"default"}):l.status==="tty_required"?n.toast.show({title:`${K(l.profileId,void 0)} requires terminal sign-in`,description:l.commandHint??l.message??void 0,variant:"default",duration:1e4}):n.toast.show({title:l.status==="timeout"?`${K(l.profileId,void 0)} sign-in timed out`:`${K(l.profileId,void 0)} sign-in failed`,description:l.message??l.auth.message??void 0,variant:"error"});return l}}).catch(l=>{if(n.signal.aborted)return;const I=U(l);c({profileId:t,active:!1,phase:"error",authUrl:null,commandHint:null,message:I,submittingCode:!1,cancelling:!1}),n.toast.show({title:`${a} sign-in failed`,description:I,variant:"error"})}).finally(()=>{me.get(t)===g&&me.delete(t),oe.get(t)===m&&oe.delete(t),m.dismiss()});return me.set(t,g),g},Mt=[],je=p().events;je?.on&&Mt.push(je.on("profilesChanged",t=>{const r=t?.data;r&&(de=0,X(r.profiles),Ye(r.profiles),r.reason==="removed"&&It(r.profileId),Xe(Z()?.directory))},{signal:n.signal}),je.on("loginProgress",t=>{const r=t?.data;if(!r)return;const[o,i]=G(r.profileId),a=s.untrack(o),c=hn(r.phase),m=r.authUrl??(r.phase==="awaiting_browser"||r.phase==="awaiting_code"||r.phase==="verifying"?a?.authUrl??null:null);i({profileId:r.profileId,active:c,phase:r.phase,authUrl:m,commandHint:r.commandHint??(r.phase==="tty_required"?a?.commandHint??null:null),message:r.message,submittingCode:c?a?.submittingCode??!1:!1,cancelling:c?a?.cancelling??!1:!1}),r.phase==="authenticated"&&!me.has(r.profileId)&&Dt(r.profileId,Z()?.directory)},{signal:n.signal}),je.on("authChanged",t=>{const r=t?.data;r&&(Le(r.profileId,r.auth),r.auth.status==="authenticated"&&!me.has(r.profileId)&&ue.get(r.profileId)?.[0]()?.error&&Ee(r.profileId,Z()?.directory,!0))},{signal:n.signal}),je.on("usageChanged",t=>{const r=t?.data?.profileId,o=t?.data?.live;if(r&&o){const[i,a]=ut(r);(!i()||o.at>=i().at)&&a(o)}!r||!ue.has(r)||re.has(r)||p().getUsage({profileId:r,cachedOnly:!0},T(Z()?.directory)).then(i=>{if(n.signal.aborted||i.error||i.buckets.length===0||re.has(r))return;const a=ue.get(r);!a||i.fetchedAt<(a[0]()?.fetchedAt??0)||a[1](i)}).catch(()=>{})},{signal:n.signal})),queueMicrotask(()=>{ge()});function vt(t){const[r,o]=s.createSignal(""),[i,a]=s.createSignal(null);let c;s.onCleanup(()=>{c!==void 0&&clearTimeout(c)});const m=()=>ze(t.profileId)[0](),g=()=>mt(t.profileId)[0](),l=()=>G(t.profileId)[0](),I=()=>{const f=m()?.status;return f==="unauthenticated"||f==="expired"},y=()=>{const f=l();return f?.active||f&&(f.phase==="tty_required"||f.phase==="error"||f.phase==="timeout")?!0:I()||!!(t.showWhenHealthy&&m()?.status==="authenticated")},P=async(f,d)=>{try{await n.system.copy(f),a(d),c!==void 0&&clearTimeout(c),c=setTimeout(()=>{c=void 0,!n.signal.aborted&&i()===d&&a(null)},1800)}catch(h){n.toast.show({title:"Copy failed",description:U(h),variant:"error"})}},L=async()=>{const f=r().trim();if(!f)return;await sr(t.profileId,f,t.directory)&&o("")},k=()=>{const f=l();return f?.active?"info":f?.phase==="error"||f?.phase==="timeout"?"danger":f?.phase==="tty_required"||I()?"warning":"neutral"};return e.createComponent(s.Show,{get when(){return y()},get children(){var f=Dr();return e.insert(f,e.createComponent(s.Show,{get when(){return l()?.active},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="tty_required"},get fallback(){return e.createComponent(s.Show,{get when(){return I()},get fallback(){return e.createComponent(s.Show,{get when(){return l()?.phase==="error"||l()?.phase==="timeout"},get fallback(){return(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),e.insert(R,(()=>{var z=e.memo(()=>!!m()?.accountEmail);return()=>z()?`Signed in as ${m().accountEmail}`:"Signed in to Claude"})()),d})()},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(R,()=>kt(l().phase)),e.insert(w,e.createComponent(s.Show,{get when(){return l()?.message},get children(){var z=$t();return e.insert(z,()=>l().message),z}}),null),d})(),(()=>{var d=Ne();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Try again"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",onClick:()=>lr(t.profileId),children:"Dismiss"}),null),d})()]}})},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>m()?.status==="expired"?"Session expired — sign in again to continue.":"Sign in required — profile is not authenticated."),e.insert(w,e.createComponent(s.Show,{get when(){return l()?.message??m()?.message},children:z=>(()=>{var O=$t();return e.insert(O,z),O})()}),null),d})(),(()=>{var d=Ne();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Sign in"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),d})()]}})},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(R,()=>l()?.message??"Interactive terminal required. Run this command to sign in:"),d})(),e.createComponent(s.Show,{get when(){return l()?.commandHint},children:d=>(()=>{var h=Ar(),w=h.firstChild;return e.insert(w,d),e.insert(h,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="cmd"?"check-small":"copy"},onClick:()=>{P(d(),"cmd")},get children(){return i()==="cmd"?"Copied":"Copy"}}),null),h})()}),(()=>{var d=Ne();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"refresh",get busy(){return g()},onClick:()=>{xe(t.profileId,t.directory,!0)},children:"Recheck"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",icon:"lock",onClick:()=>{Re(t.profileId,t.directory)},children:"Retry"}),null),d})()]}})},get children(){return[(()=>{var d=Fe(),h=d.firstChild,w=h.nextSibling,R=w.firstChild;return e.insert(h,e.createComponent(n.ui.Loader,{size:"small"})),e.insert(R,()=>kt(l().phase)),e.insert(w,e.createComponent(s.Show,{get when(){return e.memo(()=>!!l()?.message)()&&l().message!==kt(l().phase)},get children(){var z=$t();return e.insert(z,()=>l().message),z}}),null),d})(),e.createComponent(s.Show,{get when(){return l()?.authUrl},children:d=>(()=>{var h=Ne();return e.insert(h,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",icon:"square-arrow-top-right",onClick:()=>n.system.openExternal(d()),children:"Open link"}),null),e.insert(h,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",get icon(){return i()==="url"?"check-small":"copy"},onClick:()=>{P(d(),"url")},get children(){return i()==="url"?"Copied":"Copy"}}),null),h})()}),e.createComponent(s.Show,{get when(){return l()?.phase==="awaiting_code"},get children(){var d=Ir();return e.insert(d,e.createComponent(n.ui.TextInput,{label:"Verification code",placeholder:"Paste code from browser...",get value(){return r()},onInput:o,onSubmit:()=>{L()},get disabled(){return l()?.submittingCode},autofocus:!0,class:"clm-code-input"}),null),e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"contrast",get busy(){return l()?.submittingCode},get disabled(){return!r().trim()},onClick:()=>{L()},children:"Submit"}),null),d}}),(()=>{var d=Ne();return e.insert(d,e.createComponent(n.ui.Button,{size:"small",variant:"ghost-muted",get busy(){return l()?.cancelling},onClick:()=>{At(t.profileId,t.directory)},children:"Cancel"})),d})()]}})),e.effect(d=>{var h=k(),w=I()||l()?.phase==="error"?"alert":void 0;return h!==d.e&&e.setAttribute(f,"data-tone",d.e=h),w!==d.t&&e.setAttribute(f,"role",d.t=w),d},{e:void 0,t:void 0}),f}})}function cr(t,r){$(o=>{const[i,a]=s.createSignal(!1),[c,m]=s.createSignal(!1),[g,l]=s.createSignal(null),I=async()=>{if(!c()){l(null),m(!0);try{const y=await p().removeProfile({profileId:t.id,deleteConfigDir:i()},T(r));X(y.profiles),Ye(y.profiles),It(y.removedId),await Xe(r),n.screen.current()?.composer.model()?.providerID===y.removedId&&y.profiles.length>0&&await ht(y.profiles[0].id,r),n.toast.show({title:`Removed ${t.name}`,description:y.deletedConfigDir?`Deleted ${t.configDir}`:"Profile removed from OpenCode.",variant:"success"}),o.close()}catch(y){l(U(y))}finally{m(!1)}}};return e.createComponent(n.ui.Dialog,{get title(){return`Remove ${t.name}?`},get description(){return`Remove profile "${t.id}" from OpenCode.`},size:"fit",get footer(){return(()=>{var y=at();return e.insert(y,e.createComponent(n.ui.Button,{variant:"neutral",autofocus:!0,get disabled(){return c()},get onClick(){return o.close},children:"Cancel"}),null),e.insert(y,e.createComponent(n.ui.Button,{variant:"danger",icon:"outline-trash",get busy(){return c()},onClick:()=>{I()},children:"Remove profile"}),null),y})()},get children(){var y=qr(),P=y.firstChild,L=P.nextSibling;return e.insert(P,()=>t.source==="discovered"?"This will hide the profile from OpenCode without touching your files on disk unless you enable folder deletion below.":"Your ~/.claude folder is never touched."),e.insert(L,e.createComponent(n.ui.Switch,{label:"Also delete profile folder on disk",get description(){return t.configDir},get checked(){return i()},onChange:a,get disabled(){return c()}})),e.insert(y,e.createComponent(s.Show,{get when(){return i()},get children(){var k=Mr(),f=k.firstChild,d=f.nextSibling,h=d.firstChild,w=h.nextSibling;return e.insert(f,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(w,()=>t.configDir),k}}),null),e.insert(y,e.createComponent(s.Show,{get when(){return g()},children:k=>(()=>{var f=Qt(),d=f.firstChild,h=d.nextSibling;return e.insert(d,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(h,k),f})()}),null),y}})})}function bt(t){const o=Z()?.directory;ge(o),$(i=>{const a=t?.trim()??"",[c,m]=s.createSignal(a),[g,l]=s.createSignal(a?Zt(a):""),[I,y]=s.createSignal(!1),[P,L]=s.createSignal(""),[k,f]=s.createSignal(!0),[d,h]=s.createSignal(!0),[w,R]=s.createSignal(!1),[z,O]=s.createSignal(null),[N,Be]=s.createSignal(null),[E,J]=s.createSignal(!1),ke=s.createMemo(()=>{const C=new Set,b=new Set((A()??[]).map(x=>x.id)),_=o?{directory:o}:n.sessions.current()?.location;for(const x of gt()){const Q=x.data.location.provider.list(_)??[];for(const V of Q)b.has(V.id)||C.add(V.id)}return C}),ee=s.createMemo(()=>{const C=g().trim(),b=c().trim().length>0;return!C&&!b&&!I()?null:er(C,A()??[],ke())}),fe=s.createMemo(()=>{const C=P().trim();return C||tr(g(),A()??[],n.desktop?.os)}),he=()=>!w()&&c().trim().length>0&&er(g(),A()??[],ke())===null;s.createEffect(()=>{if(!E())return;const C=N();if(!C)return;const b=G(C.id)[0]();b&&!b.active&&b.phase==="authenticated"&&(J(!1),i.close())});const _e=C=>{m(C),O(null),I()||l(Zt(C))},ve=C=>{y(!0),l(C.toLowerCase()),O(null)},Pe=async()=>{if(n.desktop)try{const b=(await n.desktop.pick({directory:!0,title:"Select Claude Profile Folder"}))[0];b&&(L(b),O(null))}catch(C){O(U(C))}},ie=async()=>{if(!he())return;const C=c().trim(),b=g().trim(),_=P().trim();O(null),R(!0);try{const x=await p().addProfile({name:C,id:b,..._?{configDir:_}:{}},T(o));X(x.profiles),Ye(x.profiles),Le(x.profile.id,x.auth),await Xe(o),d()&&await ht(x.profile.id,o),n.toast.show({title:`Added ${x.profile.name}`,description:x.profile.configDir,variant:"success"}),k()&&x.auth.status!=="authenticated"?(Be(x.profile),J(!0),Re(x.profile.id,o)):i.close()}catch(x){O(U(x))}finally{R(!1)}};return e.createComponent(n.ui.Dialog,{get title(){return e.memo(()=>!!N())()?`Sign in to ${N().name}`:"Add Claude Profile"},get description(){return e.memo(()=>!!N())()?`Profile "${N().id}" is ready. Complete sign-in below.`:"Create an isolated Claude Code subscription profile. Built-in ~/.claude is untouched."},size:"fit",get footer(){return e.createComponent(s.Show,{get when(){return!N()},get fallback(){return(()=>{var C=at();return e.insert(C,e.createComponent(n.ui.Button,{variant:"neutral",get onClick(){return i.close},get children(){return(()=>{const b=N()?.id;return b&&G(b)[0]()?.active?"Skip for now":"Done"})()}})),C})()},get children(){var C=at();return e.insert(C,e.createComponent(n.ui.Button,{variant:"neutral",get disabled(){return w()},get onClick(){return i.close},children:"Cancel"}),null),e.insert(C,e.createComponent(n.ui.Button,{variant:"contrast",icon:"plus",get busy(){return w()},get disabled(){return!he()},onClick:()=>{ie()},children:"Add profile"}),null),C}})},get children(){var C=Vt();return e.insert(C,e.createComponent(s.Show,{get when(){return N()},get fallback(){return[(()=>{var b=zr();return b.firstChild,e.insert(b,e.createComponent(n.ui.TextInput,{label:"Display Name",placeholder:"e.g. Work, Personal, Claude 2",get value(){return c()},onInput:_e,onSubmit:()=>{ie()},get disabled(){return w()},autofocus:!0}),null),b})(),(()=>{var b=Lr();return b.firstChild,e.insert(b,e.createComponent(n.ui.TextInput,{label:"Profile ID",placeholder:"e.g. claude-work or claude2",get value(){return g()},onInput:ve,onSubmit:()=>{ie()},get disabled(){return w()},get invalid(){return!!ee()}}),null),e.insert(b,e.createComponent(s.Show,{get when(){return ee()},get fallback(){return jr()},children:_=>(()=>{var x=Br();return e.insert(x,_),x})()}),null),b})(),(()=>{var b=Er(),_=b.firstChild,x=_.nextSibling,Q=x.firstChild,V=x.nextSibling,tt=V.firstChild,rt=tt.nextSibling;return e.insert(Q,e.createComponent(n.ui.TextInput,{label:"Config Folder",get placeholder(){return tr(g(),A()??[],n.desktop?.os)},get value(){return P()},onInput:u=>{L(u),O(null)},get disabled(){return w()}})),e.insert(x,e.createComponent(s.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Button,{size:"normal",variant:"neutral",icon:"folder",get disabled(){return w()},onClick:()=>{Pe()},children:"Browse"})}}),null),e.insert(rt,fe),b})(),(()=>{var b=Rr();return e.insert(b,e.createComponent(n.ui.Switch,{label:"Sign in with Claude in browser",description:"Opens Claude authentication right after creating the profile.",get checked(){return k()},onChange:f,get disabled(){return w()}}),null),e.insert(b,e.createComponent(n.ui.Switch,{label:"Select in current composer",description:"Switch the active session's model selector to this profile.",get checked(){return d()},onChange:h,get disabled(){return w()}}),null),b})(),e.createComponent(s.Show,{get when(){return z()},children:b=>(()=>{var _=Qt(),x=_.firstChild,Q=x.nextSibling;return e.insert(x,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(Q,b),_})()})]},children:b=>[(()=>{var _=Tr(),x=_.firstChild,Q=x.firstChild,V=Q.nextSibling;return e.insert(Q,()=>b().name),e.insert(V,()=>b().id),_})(),(()=>{var _=Or();return e.insert(_,()=>b().configDir),_})(),e.createComponent(vt,{get profileId(){return b().id},directory:o,showWhenHealthy:!0})]})),C}})})}function qt(){const r=Z()?.directory;$(o=>{const[i,a]=s.createSignal(!1),[c,m]=s.createSignal(null),g=async P=>{a(!0);try{await ge(r,!0),await xe(void 0,r,P)}finally{a(!1)}};queueMicrotask(()=>{g(!1)});const l=()=>n.screen.current()?.composer.model()?.providerID,I=async P=>{if(!c()){m(P);try{await ht(P,r)||n.toast.show({title:"Open a session to select a profile",variant:"default"})}finally{m(null)}}},y=async P=>{if(n.desktop)try{await n.desktop.reveal(P)||n.toast.show({title:"Profile folder does not exist on disk yet",description:P,variant:"default"})}catch(L){n.toast.show({title:"Could not reveal folder",description:U(L),variant:"error"})}};return e.createComponent(n.ui.Dialog,{title:"Manage Claude Profiles",description:"Switch, authenticate, or remove isolated Claude Code profiles.",size:"large",get footer(){return(()=>{var P=at();return e.insert(P,e.createComponent(n.ui.Button,{variant:"neutral",icon:"refresh",get busy(){return i()},onClick:()=>{g(!0)},children:"Refresh"}),null),e.insert(P,e.createComponent(n.ui.Button,{variant:"neutral",icon:"plus",onClick:()=>{o.close(),bt()},children:"Add profile"}),null),e.insert(P,e.createComponent(n.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Done"}),null),P})()},get children(){var P=Vt();return e.insert(P,e.createComponent(s.Show,{get when(){return A()!==void 0},get fallback(){return(()=>{var L=Nr(),k=L.firstChild;return e.insert(L,e.createComponent(n.ui.Loader,{size:"small"}),k),L})()},get children(){return e.createComponent(s.Show,{get when(){return(A()??[]).length>0},get fallback(){return Ur()},get children(){var L=Fr();return e.insert(L,e.createComponent(s.For,{get each(){return(A()??[]).map(k=>k.id)},children:k=>{const f=()=>ft(k),d=()=>ze(k)[0]()??f()?.auth,h=()=>G(k)[0](),w=()=>gn(d()?.status),R=()=>fn(f()?.source),z=()=>l()===k,O=()=>f()?.source==="config",N=()=>O()||f()?.removable===!1,Be=()=>{const E=h();return E?E.active||E.phase==="tty_required"||E.phase==="error"||E.phase==="timeout":!1};return e.createComponent(s.Show,{get when(){return f()},children:E=>(()=>{var J=Wr(),ke=J.firstChild,ee=ke.firstChild,fe=ee.firstChild,he=fe.firstChild,_e=he.nextSibling,ve=_e.nextSibling,Pe=ve.nextSibling,ie=fe.nextSibling,C=ie.firstChild,b=ee.nextSibling;return e.insert(he,()=>E().name),e.insert(_e,()=>E().id),e.insert(ve,()=>w().label),e.insert(fe,e.createComponent(s.Show,{get when(){return R()},children:_=>(()=>{var x=Kt();return e.insert(x,_),x})()}),Pe),e.insert(Pe,()=>rr(E().autoCompactWindow)),e.insert(ee,e.createComponent(s.Show,{get when(){return d()?.accountEmail||d()?.subscriptionType},get children(){var _=Gt();return e.insert(_,()=>[d()?.accountEmail,d()?.subscriptionType].filter(Boolean).join(" · ")),_}}),ie),e.insert(C,()=>E().configDir),e.insert(ie,e.createComponent(s.Show,{get when(){return n.desktop},get children(){return e.createComponent(n.ui.Tooltip,{value:"Reveal folder",get children(){return e.createComponent(n.ui.IconButton,{icon:"folder",get label(){return`Reveal folder for ${E().name}`},size:"small",variant:"ghost-muted",onClick:()=>{y(E().configDir)}})}})}}),null),e.insert(b,e.createComponent(n.ui.Button,{size:"small",get variant(){return z()?"neutral":"contrast"},get icon(){return z()?"check-small":void 0},get busy(){return c()===E().id},get disabled(){return z()||!n.screen.current()},onClick:()=>{I(E().id)},get children(){return z()?"In use":"Use"}}),null),e.insert(b,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"lock",get disabled(){return!!h()?.active},onClick:()=>{Re(E().id,r)},get children(){return d()?.status==="authenticated"?"Re-auth":"Sign in"}}),null),e.insert(b,e.createComponent(n.ui.Button,{size:"small",variant:"danger",icon:"outline-trash",get disabled(){return N()},onClick:()=>cr(E(),r),children:"Remove"}),null),e.insert(J,e.createComponent(s.Show,{get when(){return N()},get children(){var _=Gt();return e.insert(_,()=>O()?"Defined in opencode.jsonc — edit your OpenCode config to remove.":"This profile cannot be removed."),_}}),null),e.insert(J,e.createComponent(s.Show,{get when(){return Be()},get children(){return e.createComponent(vt,{get profileId(){return E().id},directory:r})}}),null),e.effect(_=>{var x=z()?"true":"false",Q=w().tone,V=E().configDir;return x!==_.e&&e.setAttribute(J,"data-active",_.e=x),Q!==_.t&&e.setAttribute(ve,"data-tone",_.t=Q),V!==_.a&&e.setAttribute(C,"title",_.a=V),_},{e:void 0,t:void 0,a:void 0}),J})()})}})),L}})}})),P}})})}function dr(t){const r=s.createUniqueId(),[o,i]=s.createSignal(null),[a,c]=s.createSignal(null),[m,g]=s.createSignal(!1),[l,I]=s.createSignal(null),[y,P]=s.createSignal(Date.now());let L=s.untrack(()=>{const u=t.screen.composer.model()?.providerID;return Ze(u)?u:""});const k=()=>{const u=t.screen.composer.model()?.providerID;return Ze(u)?(L=u,u):L},f=()=>t.session.id,d=()=>t.session.directory,h=()=>{const u=k();return u?dt(f(),u)[0]():void 0},w=()=>{const u=k();return u?pt(u)[0]():void 0},R=()=>{const u=k();return u?Pt(u)[0]():!1},z=()=>{const u=k();return u?ze(u)[0]():void 0},O=()=>{const u=k();return u?G(u)[0]():void 0};s.createEffect(()=>{const u=f(),q=k(),F=d();q&&s.untrack(()=>{ge(F),et(u,q,F,!0),xe(q,F,!1),Ee(q,F,!1).then(()=>{n.signal.aborted||P(Date.now())})})});const N=()=>h()?.mode??"auto",Be=()=>xt.find(u=>u.id===N())??xt[1],E=()=>{const u=k();return u?ft(u):void 0},J=()=>{const u=k();return u?K(u,h()):"Claude"},ke=()=>rr(h()?.autoCompactWindow??E()?.autoCompactWindow),ee=()=>{const u=z()?.status;return u==="unauthenticated"||u==="expired"},fe=()=>{const u=h();return u?.busy?"busy":O()?.active||ee()?"warning":u?.lastError?"error":u?.connected?"connected":"idle"},he=()=>{const u=h();return u?.busy?"Running":O()?.active?"Signing in":ee()?"Sign in required":u?.lastError?"Error":u?.connected?"Connected":"Standby"},_e=()=>{const u=E()?.configDir,q=z()?.accountEmail;return`${J()} — ${he()}${q?` · ${q}`:""}${u?` (${u})`:""}`},ve=()=>l()??h()?.lastError??null,Pe=()=>ee()||O()?.active?null:pn(w()?.credentialExpiresAt??z()?.credentialExpiresAt,y()),ie=async u=>{const q=k();if(!q||o()!==null||N()===u)return;const F=f(),se=d();I(null),i(u);const be=ne(F,q),Y=Se(be);try{const te=await p().setMode({sessionID:F,profileId:q,mode:u},T(se));$e(F,q,te,Y)}catch(te){I(U(te))}finally{i(null)}},C=()=>h()?.chrome??!1,b=async u=>{const q=k();if(!q||a()!==null||C()===u)return;const F=f(),se=d();I(null),c(u);const be=ne(F,q),Y=Se(be);try{const te=await p().setChrome({sessionID:F,profileId:q,enabled:u},T(se));$e(F,q,te,Y)}catch(te){I(U(te))}finally{c(null)}},_=async()=>{const u=k();if(!u||m())return;const q=f(),F=d();I(null),g(!0);const se=ne(q,u),be=Se(se);try{const Y=await p().resetSession({sessionID:q,profileId:u},T(F));$e(q,u,Y,be),n.toast.show({title:`${K(u,Y)} session reset`,description:"Next turn will start a fresh Claude Code session.",variant:"success"})}catch(Y){I(U(Y))}finally{g(!1)}},x=()=>{const u=k();!u||R()||Ee(u,d(),!0).then(()=>{n.signal.aborted||P(Date.now())})},Q=`${r}-mode`,V=`${r}-mode-hint`,tt=`${r}-chrome`,rt=`${r}-chrome-hint`;return(()=>{var u=Hr(),q=u.firstChild,F=q.firstChild,se=F.firstChild,be=se.nextSibling,Y=F.nextSibling,te=Y.firstChild,Te=q.nextSibling,zt=Te.firstChild,pr=zt.firstChild,wt=zt.nextSibling,Lt=wt.nextSibling,Et=Te.nextSibling,Rt=Et.firstChild,mr=Rt.firstChild,Ct=Rt.nextSibling,jt=Ct.nextSibling,Bt=Et.nextSibling,Tt=Bt.firstChild,gr=Tt.firstChild,nt=gr.nextSibling,fr=nt.firstChild,hr=Tt.nextSibling,Ot=Bt.nextSibling,St=Ot.firstChild;return e.insert(be,J),e.insert(Y,e.createComponent(s.Show,{get when(){return z()?.subscriptionType},children:S=>(()=>{var D=Kt();return e.insert(D,S),D})()}),te),e.insert(te,ke),e.insert(u,e.createComponent(s.Show,{get when(){return k()},children:S=>e.createComponent(vt,{get profileId(){return S()},get directory(){return d()}})}),Te),e.insert(u,e.createComponent(s.Show,{get when(){return ve()},children:S=>(()=>{var D=Qr(),B=D.firstChild,M=B.nextSibling;return e.insert(B,e.createComponent(n.ui.Icon,{name:"circle-exclamation",size:"small"})),e.insert(M,S),e.effect(()=>e.setAttribute(D,"title",S())),D})()}),Te),e.insert(u,e.createComponent(s.Show,{get when(){return Pe()},children:S=>(()=>{var D=Vr(),B=D.firstChild,M=B.nextSibling;return e.insert(B,e.createComponent(n.ui.Icon,{name:"warning",size:"small"})),e.insert(M,S),e.effect(()=>e.setAttribute(D,"title",S())),D})()}),Te),e.setAttribute(pr,"id",Q),e.setAttribute(wt,"aria-labelledby",Q),e.insert(wt,e.createComponent(s.For,{each:xt,children:S=>{const D=()=>N()===S.id,B=()=>o()===S.id;return(()=>{var M=Yt(),Ie=M.firstChild;return M.$$click=()=>{ie(S.id)},e.setAttribute(M,"aria-describedby",V),e.insert(Ie,()=>S.label),e.insert(M,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(n.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var j=Jt();return e.insert(j,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),j}})}}),null),e.effect(j=>{var ae=D(),le=o()!==null;return ae!==j.e&&e.setAttribute(M,"aria-pressed",j.e=ae),le!==j.t&&(M.disabled=j.t=le),j},{e:void 0,t:void 0}),M})()}})),e.setAttribute(Lt,"id",V),e.insert(Lt,()=>Be().detail),e.setAttribute(mr,"id",tt),e.setAttribute(Ct,"aria-labelledby",tt),e.insert(Ct,e.createComponent(s.For,{each:nn,children:S=>{const D=()=>C()===S.enabled,B=()=>a()===S.enabled;return(()=>{var M=Yt(),Ie=M.firstChild;return M.$$click=()=>{b(S.enabled)},e.setAttribute(M,"aria-describedby",rt),e.insert(Ie,()=>S.label),e.insert(M,e.createComponent(s.Show,{get when(){return!B()},get fallback(){return e.createComponent(n.ui.Loader,{size:"small"})},get children(){return e.createComponent(s.Show,{get when(){return D()},get children(){var j=Jt();return e.insert(j,e.createComponent(n.ui.Icon,{name:"check-small",size:"small"})),j}})}}),null),e.effect(j=>{var ae=D(),le=a()!==null;return ae!==j.e&&e.setAttribute(M,"aria-pressed",j.e=ae),le!==j.t&&(M.disabled=j.t=le),j},{e:void 0,t:void 0}),M})()}})),e.setAttribute(jt,"id",rt),e.insert(jt,()=>C()?"Claude can drive your browser via the Claude in Chrome extension.":"Uses your Claude settings. Turn on to let Claude drive your browser."),nt.$$click=x,e.insert(nt,e.createComponent(s.Show,{get when(){return R()},get fallback(){return e.createComponent(n.ui.Icon,{name:"refresh",size:"small"})},get children(){return e.createComponent(n.ui.Loader,{size:"small"})}}),fr),e.insert(hr,e.createComponent(s.Show,{get when(){return w()},get fallback(){return(()=>{var S=Xt();return e.insert(S,()=>R()?"Loading quota...":"Click Refresh to load quota."),S})()},children:S=>e.createComponent(s.Show,{get when(){return e.memo(()=>!S().error)()&&S().buckets.length>0},get fallback(){return(()=>{var D=Xt();return e.insert(D,()=>S().error??"No quota data available."),D})()},get children(){return[e.createComponent(s.For,{get each(){return S().buckets},children:D=>{const B=Math.max(0,Math.min(100,Math.round(D.remainingPercent))),M=un(B),Ie=ot(D.resetLabel);return(()=>{var j=Jr(),ae=j.firstChild,le=ae.firstChild,Ft=le.firstChild,vr=ae.nextSibling,Nt=vr.firstChild;return e.insert(le,()=>D.label,Ft),e.insert(Ft,`${B}% left`),e.insert(ae,e.createComponent(s.Show,{when:Ie,get children(){var Ut=Kr();return e.insert(Ut,Ie),Ut}}),null),e.setAttribute(Nt,"data-tone",M),e.setStyleProperty(Nt,"width",`${B}%`),j})()}}),e.createComponent(s.Show,{get when(){return S().activity.length>0},get children(){var D=Gr();return e.insert(D,e.createComponent(s.For,{get each(){return S().activity},children:B=>(()=>{var M=Yr();return e.insert(M,()=>ar(B)),M})()})),D}})]}})})),e.insert(Ot,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"reset",get busy(){return m()},class:"clm-action-btn",onClick:()=>{_()},children:"Reset session"}),St),e.insert(St,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"plus",class:"clm-action-btn",onClick:()=>{t.close(),bt()},children:"Add profile"}),null),e.insert(St,e.createComponent(n.ui.Button,{size:"small",variant:"neutral",icon:"sliders",class:"clm-action-btn",onClick:()=>{t.close(),qt()},children:"Manage"}),null),e.effect(S=>{var D=_e(),B=fe(),M=R();return D!==S.e&&e.setAttribute(q,"title",S.e=D),B!==S.t&&e.setAttribute(se,"data-state",S.t=B),M!==S.a&&(nt.disabled=S.a=M),S},{e:void 0,t:void 0,a:void 0}),u})()}const ur=t=>{const r=ut(t)[0](),o=pt(t)[0]();if(o&&!o.error&&o.buckets.length>0&&(!r||o.fetchedAt>=r.at))return{percent:Math.max(...o.buckets.map(i=>i.usedPercent)),lines:o.buckets.map(i=>{const a=ot(i.resetLabel);return`${i.label}: ${Math.round(i.usedPercent)}% used${a?`, ${a}`:""}`})};if(r&&r.windows.length>0)return{percent:Math.max(...r.windows.map(i=>i.usedPercent)),lines:r.windows.map(i=>{const a=dn[i.name]??i.name.replace(/_/g," "),c=i.resetLabel?ot(i.resetLabel):"";return`${a}: ${i.usedPercent}% used${c?`, ${c}`:""}`})}};n.add(ce.ComposerPill,{id:"controls",order:1e3,show(t){const r=t.screen.composer.model()?.providerID;if(!Ze(r))return;const o=t.session.id,i=t.session.directory,[a]=s.untrack(()=>dt(o,r)),[c]=s.untrack(()=>ze(r)),[m]=s.untrack(()=>G(r));or(o,r,i);const g=a(),l=c(),I=m(),y=g?.mode??"auto",P=K(r,g),L=l?.status==="unauthenticated"||l?.status==="expired",k=rn[y];let f,d="Standby";g?.busy?(f="success",d="Running"):I?.active?(f="warning",d="Signing in..."):L?(f="warning",d="Sign in required"):g?.lastError?(f="danger",d="Error"):g?.connected&&(f="success",d="Connected");const h=`${P} — ${d}`,w=s.untrack(()=>ur(r));if(!w)return{icon:"brain",label:k,title:h,tone:f};const R=Math.min(100,Math.max(0,Math.round(w.percent/He)*He)),z=w.percent>=90?"danger":w.percent>=75?"warning":void 0;return{icon:n.icons[`quota${R}`]??"brain",label:k,title:`${h}
${w.lines.join(`
`)}`,tone:z??f}},menu:t=>dr(t)});const yt=async t=>{const r=n.screen.current()?.composer.model()?.providerID;if(Ze(r))return r;const o=await ge(t)??A()??[];if(o.length!==0)return o.length===1?o[0].id:s.runWithOwner(v,()=>n.dialogs.select({title:"Claude Multiuser: Select Profile",options:o.map(i=>({title:i.name,description:i.configDir,value:i.id}))}))};return n.add(ce.Command,()=>({id:"add-profile",title:"Claude Multiuser: Add Profile",description:"Create and sign in to an isolated Claude Code profile",keywords:"claude profile account login add new setup",section:"model",slash:{name:"claude-add-profile",arguments:!0},run:t=>{const r=typeof t=="string"?t.trim():"";bt(r||void 0)}})),n.add(ce.Command,()=>({id:"profiles",title:"Claude Multiuser: Manage Profiles",description:"View, switch, sign in, or remove Claude Code profiles",keywords:"claude profiles accounts manage login remove",section:"model",slash:{name:"claude-profiles"},run:()=>{qt()}})),n.add(ce.Command,()=>({id:"reset",title:"Claude Multiuser: Reset Session",section:"session",slash:{name:"claude-reset"},run:async()=>{const t=Z();if(!t){n.toast.show({title:"No active session to reset",variant:"default"});return}const r=await yt(t.directory);if(!r)return;const o=ne(t.sessionID,r),i=Se(o);try{const a=await p().resetSession({sessionID:t.sessionID,profileId:r},T(t.directory));$e(t.sessionID,r,a,i),n.toast.show({title:`${K(r,a)} session reset`,variant:"success"})}catch(a){n.toast.show({title:"Failed to reset Claude session",description:U(a),variant:"error"})}}})),n.add(ce.Command,()=>({id:"chrome",title:"Claude Multiuser: Toggle Claude in Chrome",section:"session",slash:{name:"claude-chrome"},run:async()=>{const t=Z();if(!t){n.toast.show({title:"No active session",variant:"default"});return}const r=await yt(t.directory);if(!r)return;const o=ne(t.sessionID,r);try{const i=await p().getState({sessionID:t.sessionID,profileId:r},T(t.directory)),a=Se(o),c=await p().setChrome({sessionID:t.sessionID,profileId:r,enabled:!i.chrome},T(t.directory));$e(t.sessionID,r,c,a),n.toast.show({title:`Claude in Chrome ${c.chrome?"on":"off"}`,description:c.chrome?"Make sure the Claude in Chrome extension is installed and connected.":void 0,variant:"success"})}catch(i){n.toast.show({title:"Failed to toggle Claude in Chrome",description:U(i),variant:"error"})}}})),n.add(ce.Command,()=>({id:"usage",title:"Claude Multiuser: Show Quota & Resets",section:"session",slash:{name:"claude-usage"},run:async()=>{const t=Z(),r=await yt(t?.directory);if(!r){n.toast.show({title:"No Claude profile selected",variant:"default"});return}const o=K(r,void 0),i=n.toast.show({title:`Fetching ${o} quota...`,variant:"loading",persistent:!0});try{const a=await Ee(r,t?.directory,!0);if(!a||n.signal.aborted)return;n.toast.show({title:a.error?`${o} quota error`:`${o} Quota & Resets`,description:mn(a),variant:a.error?"error":"default",duration:1e4})}catch(a){n.toast.show({title:`${o} quota error`,description:U(a),variant:"error"})}finally{i.dismiss()}}})),()=>{for(const t of Mt)try{t()}catch{}for(const t of oe.values())try{t.dismiss()}catch{}oe.clear(),me.clear(),ye.clear(),we.clear(),Ae.clear(),Me.clear(),Qe.clear(),Ve.clear(),Ge.clear(),ue.clear(),st.clear(),re.clear(),Ke.clear(),ct.clear(),qe.clear(),Ce.clear(),pe.clear(),Je.clear()}}});e.delegateEvents(["click"]);exports.default=bn;
