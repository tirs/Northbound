export const meshVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 tint;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
uniform mat4 model,viewProjection;
uniform mat4 bones[52];
uniform int skinned;
out vec3 P,N,C;
void main(){
 mat4 transform=model;
 if(skinned==1){
   mat4 b=bones[int(joints.x)]*weights.x+bones[int(joints.y)]*weights.y+
          bones[int(joints.z)]*weights.z+bones[int(joints.w)]*weights.w;
   transform=model*b;
 }
 vec4 w=transform*vec4(position,1.);
 P=w.xyz; N=mat3(transform)*normal; C=tint.rgb;
 gl_Position=viewProjection*w;
}`
export const shadowFragment = `#version 300 es
precision highp float;
void main(){}
`
const world = `
uniform vec3 eye,light,firePos;
uniform float time,flame,storm,dusk;
uniform sampler2D mountain;
float hash(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
 h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 sky(vec3 dir) {
 float u=atan(dir.x,-dir.z)/1.57079633+.403;
 float v=.781-asin(clamp(dir.y,-1.,1.))*2.17;
 vec3 plate=texture(mountain,vec2(u,clamp(v,.001,.99))).rgb;
 vec3 zenith=vec3(.15,.225,.345);
 plate=mix(plate,zenith,smoothstep(-.04,.52,-v));
 float halo=pow(max(0.,dot(dir,light)),26.);
 return plate+vec3(1.,.59,.26)*(.14*halo+.55*pow(halo,13.));
}
vec3 grade(vec3 color,vec2 uv){
 vec2 q=uv-.5;
 color=mix(color,color*vec3(.25,.39,.60),dusk);
 color=pow(max(color,vec3(0.)),vec3(1.09))*1.025;
 color*=1.0-.60*dot(q,q);
 return color+.018*(hash(gl_FragCoord.xy)-.5);
}
`
export const fullVertex = `#version 300 es
out vec2 uv;
void main(){
 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(uv*2.-1.,1.,1.);
}`
export const background =
  `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform mat4 inverseVP;
` +
  world +
  `
void main(){
 vec4 ray=inverseVP*vec4(uv*2.-1.,.95,1.);
 vec3 dir=normalize(ray.xyz/ray.w-eye);
 vec3 c=sky(dir);
 c=mix(c,vec3(.69,.758,.82),storm*.7);
 pixel=vec4(grade(c,uv),1.);
}`
export const surface =
  `#version 300 es
precision highp float;
in vec3 P,N,C;
out vec4 pixel;
uniform int kind;
uniform vec4 base;
uniform vec2 size;
uniform float rough;
uniform sampler2D iceTex;
uniform highp sampler2DShadow depthMap;
uniform mat4 shadowVP;
uniform vec4 actors;
uniform float texel;
uniform vec3 wreckPos;
` +
  world +
  `
float visibility(vec3 position, float slope){
 vec4 lp=shadowVP*vec4(position,1.);
 vec3 sc=lp.xyz*.5+.5;
 float edge=max(abs(sc.x-.5),abs(sc.y-.5));
 if(edge>.499||sc.z>1.||sc.z<0.)return 1.;
 float amount=0.;
 sc.z-=.00027+texel*.42*(1.-slope);
 for(int i=0;i<4;i++){
  vec2 off=vec2(i&1,i>>1)-.5;
  amount+=texture(depthMap,sc+vec3(off*texel*1.19,0.0));
 }
 return mix(amount*.25,1.,smoothstep(.43,.49,edge));
}
void main(){
 vec3 n=normalize(N);
 float d=distance(eye,P);
 vec3 v=(eye-P)/d;
 if(dot(n,v)<0.)n=-n;
 vec3 albedo=C*base.rgb;
 float slope=max(0.,dot(n,light));
 float shade=visibility(P+n*.012,slope);
 float direct=shade*(1.-storm*.72);
 vec3 sunlight=vec3(1.27,.81,.49);
 vec3 ambient=mix(vec3(.135,.148,.188),vec3(.42,.548,.753),n.y*.5+.5);
 vec3 warm=firePos-P;
 float fd=length(warm);
 float glow=flame*(1.+.12*sin(time*17.)+.1*sin(time*31.))/(.46+fd*fd);
 vec3 lantern=glow*vec3(3.4,.96,.185)*(.5+.5*dot(n,normalize(warm)));
 vec3 finish;
 if(kind==1){
  vec2 p=P.xz;
  float jitter=noise(p*.625)*.32+noise(p*2.36)*.14+noise(p*9.)*.064;
  float drift=noise(p*vec2(.16,.38)+jitter*.67)*.6+noise(p*vec2(.037,.12))*.4;
  float crack=length(p-vec2(1.,-45.));
  float thin=1.-smoothstep(6.8,9.2,crack+1.5*jitter);
  float coast=max(max(abs(p.x+2.)-25.,-p.y-54.),p.y-11.);
  float snow=smoothstep(.63,.81,drift+.245*jitter+.08*smoothstep(8.,38.,d)+clamp(coast*.11,0.,.9))*(1.-thin);
  vec3 a=texture(iceTex,p*.109+jitter*.013).rgb;
  vec3 b=texture(iceTex,(p*mat2(.81,.59,-.59,.81))*.036).rgb;
  vec3 iceColor=(a*.59+b*.41)*vec3(.66,.67,.77);
  iceColor*=1.-thin*.65;
  if(thin>0.)iceColor+=max(0.,a.r-.52)*vec3(.64,.8,1.2);
  vec3 r=reflect(-v,n);
  r.y+=.024*(a.r-.25)+.009*(jitter-.32);
  float reflection=.05+.57*pow(1.-max(0.,v.y),3.);
  vec3 ice=mix(iceColor,sky(normalize(r)),reflection);
  float spec=pow(max(dot(r,light),0.),95.)*.84;
  ice+=sunlight*spec*direct;
  ice*=mix(vec3(.77,.79,.86),vec3(1.18,1.055,.98),direct);
  float grain=noise(p*125.);
  vec3 powder=sqrt(vec3(.79,.8,.842)*(ambient*.87+sunlight*direct*slope*.91));
  powder*=.853+.14*jitter+.075*b.r+.048*grain+.06*a.g;
  finish=mix(ice,powder,snow);
  float ao=1.-.67*exp(-3.8*length((p-actors.xy)*vec2(1.2,1.)))-.59*exp(-4.1*length(p-actors.zw));
  vec2 rel=p-wreckPos.xz;
  float wreckShade=exp(-length(mat2(.515,.857,-.857,.515)*rel*vec2(.89,.38)));
  finish*=ao*(1.-.72*wreckShade)*(.57+.43*shade);
  finish+=lantern*.58;
 }else{
  vec3 reflected=reflect(-v,n);
  float rim=pow(1.-max(0.,dot(v,n)),3.);
  float spec=pow(max(0.,dot(n,normalize(light+v))),mix(128.,8.,rough))*(1.-rough)*direct;
  float detail=noise(P.xz*79.+P.y*73.);
  vec3 lightMix=ambient*.72+sunlight*slope*direct;
  vec3 linear=albedo*lightMix*(.92+.12*detail)+spec*sunlight*.42;
  linear+=vec3(.093,.135,.21)*rim*(1.-rough*.82)+sunlight*rim*direct*slope*.23;
  if(rough<.38)linear+=sky(reflected)*(.2+rim*.4)*(1.-rough);
  linear+=albedo*lantern*(1.+dusk*4.);
  finish=sqrt(max(linear,vec3(.0)));
 }
 float haze=1.-exp(-pow(d*(.009+storm*.022),1.64));
 vec3 mist=mix(vec3(.595,.684,.774),vec3(.735,.78,.84),storm);
 finish=mix(finish,mist,clamp(haze,0.,.95));
 pixel=vec4(grade(finish,gl_FragCoord.xy/size),1.);
}
`
export const fleckVertex = `#version 300 es
precision highp float;
uniform mat4 viewProjection;
uniform vec3 eye,source;
uniform float time,screen,storm;
uniform int style;
out vec4 color;
float h(float t){return fract(sin(t*17.391+3.23)*4537.15);}
void main(){
 float i=float(gl_VertexID);
 float a=h(i+5.),b=h(i+7.),c=h(i+23.);
 vec3 p;
 float radius;
 if(style==0){
  vec3 start=vec3(a,b,c)*vec3(24.,13.,24.);
  vec3 offset=vec3(-time*(1.37+storm*2.2)+sin(time+c*10.)*.42,-time*(.7+a*.9),time*.29);
  p=eye+mod(start+offset-eye,vec3(24.,13.,24.))-vec3(12.,6.5,12.);
  float d=distance(eye,p);
  color=vec4(.91,.953,1.,(.3+.41*a)*(1.-smoothstep(8.,12.,d))*smoothstep(.36,1.1,d));
  radius=(.006+.018*b);
 }else if(style==1||style==4){
  float f=fract(b+time*(.09+c*.065));
  float k=style==1?1.:.35;
  p=source+vec3((a-.5)*(1.2+f*2.)-f*f*7.,f*7.,(c-.5)*1.8+sin(f*5.)*.35)*k;
  color=vec4(mix(vec3(.16,.173,.192),vec3(.49,.5,.52),f),.14*sin(f*3.14));
  radius=(1.+f*3.)*k;
 }else if(style==2){
  float f=fract(a+time*(.9+c*.85));
  p=source+vec3((b-.5)*(.56-f*.45)-f*f*.22,f*.76,(c-.5)*.52*(1.-f));
  radius=(.38-.26*f);
  color=vec4(1.,.74-.53*f,.15-.12*f,.5*(1.-f));
 }else if(style==3){
  float f=fract(c+time*.58);
  p=source+vec3((b-.5)*.56-f*f*1.4,f*(1.+2.*a),c-.5);
  radius=.019;color=vec4(1.,.44,.11,1.-f);
 }else{
  float f=fract(c*.16+time*.49);
  p=source+vec3(-f*.63+(.5-a)*.15,.25*f,.16*(b-.5));
  color=vec4(.84,.88,.95,.09*sin(f*3.14)*(1.-f));
  radius=.10+f*.37;
 }
 gl_Position=viewProjection*vec4(p,1.);
 gl_PointSize=clamp(radius*screen/max(.1,gl_Position.w),1.15,220.);
}`
export const fleckFragment = `#version 300 es
precision highp float;
in vec4 color;
out vec4 pixel;
void main(){
 float a=length(gl_PointCoord-.5);
 pixel=vec4(color.rgb,color.a*(1.-smoothstep(.04,.5,a)));
}`
