import { channelRocks } from '../world/timber.ts'

export const meshVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 tint;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec2 uv0;
out vec2 uv;
out vec3 rest;
uniform mat4 model,viewProjection;
uniform mat4 bones[52];
uniform int skinned;
uniform highp int wild;
out vec3 P,N,C;
void main(){
 mat4 transform=model;
 if(skinned==1){
   mat4 b=bones[int(joints.x)]*weights.x+bones[int(joints.y)]*weights.y+
          bones[int(joints.z)]*weights.z+bones[int(joints.w)]*weights.w;
   transform=model*b;
 }
 vec3 body=position;
 if(wild==1){
   body.z+=.049*smoothstep(.57,.72,position.z);
   body.y-=.062*smoothstep(.34,.71,position.z);
   body.y+=.038*smoothstep(.35,.65,position.y)*(1.-smoothstep(.23,.42,abs(position.z)));
   body.x*=.91+.2*smoothstep(.27,.45,position.z);
 }
 vec4 w=transform*vec4(body,1.);
 uv=uv0; rest=position; P=w.xyz; N=mat3(transform)*normal; C=tint.rgb;
 gl_Position=viewProjection*w;
}`
export const shadowFragment = `#version 300 es
precision highp float;
void main(){}
`
const world = `
uniform vec3 eye,light,firePos;
uniform highp int chapter;
uniform float time,flame,storm,dusk;
uniform sampler2D mountain,summit;
float hash(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
 h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 sky(vec3 dir) {
 float theta=atan(dir.x,-dir.z);
 float elevation=asin(clamp(dir.y,-1.,1.));
 float frontV=.918-elevation*2.04;
 float backV=.845-elevation*1.36;
 float rear=atan(-dir.x,dir.z);
 float offset=chapter==3?.216:chapter==5?-.173:chapter==6?-.091:0.;
 vec3 front=texture(summit,vec2(.565+theta*.505+offset,clamp(frontV,.001,.99))).rgb;
 vec3 back=texture(mountain,vec2(.5+rear*.225,clamp(backV,.001,.989))).rgb;
 float blend=smoothstep(.819,1.092,abs(theta+.116));
 vec3 plate=mix(front,back,blend);
 vec3 zenith=vec3(.143,.221,.312);
 plate=mix(plate,zenith,smoothstep(-.03,.66,-mix(frontV,backV,blend)));
 if(chapter>=2){
   plate=mix(plate,plate*vec3(1.22,1.03,.83)+vec3(.072,.036,.012),1.-smoothstep(.07,.51,dir.y));
   plate=mix(vec3(.642,.693,.73),plate,smoothstep(-.048,.045,dir.y));
   float gleam=clamp(dot(dir,light),0.,1.);
   plate+=vec3(.35,.191,.058)*pow(gleam,12.);
   plate+=vec3(1.7,1.35,.86)*smoothstep(.99965,.99996,gleam);
 }
 if(chapter>=3) {
   vec2 layer=dir.xz/(.25+max(.01,dir.y));
   layer.x+=.024*time;
   float veil=.54*noise(1.3*layer)+.29*noise(layer*vec2(5.4,7.))+ .17*noise(layer*17.);
   vec3 cloud=mix(vec3(.479,.536,.63),vec3(.87,.895,.92),veil);
   float cover=smoothstep(.74-storm*.76,.91-storm*.71,veil);
   plate=mix(plate,cloud,cover*smoothstep(.02,.31,dir.y));
   if(chapter==6) {
     float gold=pow(max(0.,dot(dir,light)),4.);
     plate+=vec3(.22,.077,.0)*gold*(1.-storm);
     vec2 valley=dir.xz/(.16+abs(dir.y))+.017*time;
     float mist=.56*noise(2.7*valley)+.31*noise(9.*valley)+.13*noise(19.*valley);
     float bank=1.-smoothstep(-.11,.06,dir.y-.083*(mist-.4));
     plate=mix(plate,vec3(.68,.716,.781)*(.84+.35*mist),bank*.69);
   }
 }
 float halo=pow(clamp(dot(dir,light),0.,1.),29.);
 return plate+vec3(1.,.63,.34)*(.135*halo+.54*pow(halo,13.));
}
float snowFog(float d,vec3 at){
 float density=.00695+storm*.0195;
 if(chapter>=3){
   float spindrift=smoothstep(.44,.96,storm);
   float gust=noise((at.xz+vec2(time*3.88,0.))*.098);
   density+=spindrift*(.014+.038*gust);
   d=max(0.,d-3.5);
 }
 return 1.-exp(-pow(d*density,1.61));
}
vec3 snowTint(){
 if(chapter==4||storm>.9)return vec3(.765,.825,.88);
 return mix(vec3(.558,.636,.703),vec3(.735,.78,.84),storm);
}
vec3 grade(vec3 color,vec2 uv){
 vec2 q=uv-.5;
 color=mix(color,color*vec3(.25,.39,.60),dusk);
 if(chapter==6)color*=mix(vec3(1.11,1.025,.95),vec3(.85,.94,1.03),storm);
 color=pow(max(color,vec3(0.)),vec3(1.09))*1.025;
 color*=1.0-.46*dot(q,q);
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
 if(chapter>=3) {
  float cover=clamp(.72*storm+.4*smoothstep(.58,.96,storm),0.,1.);
  c=mix(c,snowTint(),cover);
 }else c=mix(c,vec3(.69,.758,.82),storm*.7);
 pixel=vec4(grade(c,uv),1.);
}`
export const surface =
  `#version 300 es
precision highp float;
in vec3 P,N,C;
in vec3 rest;
in vec2 uv;
uniform int material,mirrored,hasReflection;
uniform highp int wild;
uniform sampler2D faceTex,coatTex,maskTex,wearTex,iceMirror;
out vec4 pixel;
uniform int kind;
uniform vec4 base;
uniform vec2 size;
uniform float rough;
uniform sampler2D iceTex;
uniform highp sampler2DShadow depthMap;
uniform mat4 shadowVP;
uniform vec4 actors;
uniform vec3 contacts[3];
uniform float texel;
uniform vec3 wreckPos;
` +
  world +
  `

// Small wakes share their anchors with the channel boulders.
float wake(vec2 at,vec3 rock){
  vec2 q=(at-rock.xy)/rock.z;
  float pool=length(q*vec2(.73,1.));
  float spume=1.-smoothstep(.88,1.41,pool);
  float v=abs(abs(q.y)-.72-.2*q.x);
  return max(spume, (1.-smoothstep(.0,.35,v))*smoothstep(.0,.45,q.x)*(1.-smoothstep(.52,3.2,q.x)));
}
float wade(vec2 at,vec2 actor){
  float d=length(at-actor);
  float ring=.52+.48*sin(d*32.-time*9.);
  return ring*(1.-smoothstep(.14,.89,d));
}
vec3 current(vec2 p,vec3 v,float direct) {
  float ford=1.-smoothstep(1.7,3.52,abs(p.x-14.));
  float depth=1.-smoothstep(2.96,4.44,abs(p.y+154.)+.29*noise(p*1.12));
  float speed=time*1.13;
  vec2 flow=p-vec2(speed,0.);
  float broad=noise(flow*vec2(1.23,2.45));
  float small=noise((p-vec2(time*.69,0.))*vec2(2.92,8.7)+broad*1.88);
  float ripple=noise(flow*vec2(7.4,24.2)+small*1.24);
  float turbulence=0.;
  ${channelRocks.map(([x, z, r]) => 'turbulence=max(turbulence,wake(p,vec3(' + [x, z, r].map((n) => n.toFixed(2)).join(',') + ')));').join('\n  ')}
  float splash=max(wade(p,actors.xy),wade(p,actors.zw))*ford;
  float churn=max(turbulence,.61*ford)+.63*splash;
  vec2 slope=vec2(small-.51+.12*sin(flow.x*3.28),ripple-.5+.21*(broad-.5))*(1.+churn*.86);
  vec3 n=normalize(vec3(.105*slope.x,1.,.207*slope.y));
  vec3 r=reflect(-v,n);
  r.y=max(.002,r.y);
  float fresnel=.18+.7*pow(1.-clamp(dot(v,n),.0,1.),3.);
  vec3 reflected=sky(normalize(r));
  if(hasReflection==1){
    vec2 coord=gl_FragCoord.xy/size+slope*vec2(.018,.084);
    vec4 local=texture(iceMirror,coord);
    reflected=reflected*(1.-local.a)+local.rgb;
  }
  vec3 bed=mix(vec3(.187,.267,.268),vec3(.044,.208,.223),depth*(1.-ford));
  bed+=vec3(.079,.108,.094)*noise(p*7.+small*.63)*(1.-depth*.86*(1.-ford));
  vec3 c=mix(bed,reflected*vec3(.71,.86,.91),fresnel);
  float gloss=max(dot(normalize(r),light),0.);
  c+=vec3(1.,.73,.45)*(pow(gloss,240.)*.94+pow(gloss,46.)*.34)*direct;
  float foam=max(churn,smoothstep(3.67,4.33,abs(p.y+154.)));
  foam=smoothstep(.65,1.085,.46*foam+.28*broad+.26*small+.27*ripple);
  c=mix(c,vec3(.78,.868,.863),foam);
  return c*(.75+.25*direct);
}

// The blink follows the eye contours in the head's UV chart.
vec3 eyelid(vec3 skin, vec2 coords){
  vec2 px=coords*1254.;
  float cycle=mod(time+.21*sin(time*.63),3.84);
  float drop=smoothstep(.63,.724,cycle)*(1.-smoothstep(.757,.894,cycle));
  if(drop<.001||abs(px.y-539.)>65.)return skin;
  float center=px.x<632.?448.:818.;
  float side=px.x<632.?1.:-1.;
  float x=(px.x-center)/94.*side;
  if(abs(x)>1.13)return skin;
  float curve=clamp(1.-x*x,0.,1.);
  float base=551.+9.*x;
  float upper=base-curve*46.;
  float lower=base+curve*16.;
  float seam=mix(upper,lower,drop);
  float contour=1.-smoothstep(.866,1.06,abs(x));
  float opacity=contour*smoothstep(upper-20.,upper-4.,px.y)*(1.-smoothstep(seam-2.,seam+2.,px.y));
  vec3 lid=textureLod(faceTex,vec2(px.x,488.+(px.y-536.)*.22)/1254.,1.2).rgb;
  lid*=vec3(1.04,.967,.948)*(.91+.122*curve);
  vec3 shade=mix(skin,lid,opacity*smoothstep(.0,.24,drop));
  float lash=1.-smoothstep(1.3,6.6,abs(px.y-seam));
  return shade*(1.-lash*contour*.78*smoothstep(.0,.25,drop));
}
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
 if(mirrored==1&&P.y<-.02)discard;
 vec3 n=normalize(N);
 float d=distance(eye,P);
 vec3 v=(eye-P)/d;
 if(dot(n,v)<0.)n=-n;
 vec3 albedo=C*base.rgb;
 float slope=max(0.,dot(n,light));
 float shade=visibility(P+n*.014,slope);
 float direct=shade*(1.-storm*.72);
 vec3 sunlight=vec3(1.19,.84,.56);
 vec3 ambient=mix(vec3(.178,.197,.227),vec3(.47,.596,.775),n.y*.5+.5);
 vec3 warm=firePos-P;
 float fd=length(warm);
 float glow=flame*(1.+.12*sin(time*17.)+.1*sin(time*31.))/(.46+fd*fd);
 vec3 lantern=glow*vec3(3.4,.96,.185)*(.5+.5*dot(n,normalize(warm)));
 vec3 finish;
 if(kind==3){
  vec2 sole=C.xy*2.-1.;
  float toe=length((sole-vec2(.0,.39))*vec2(1.11,1.69));
  float heel=length((sole+vec2(0.,.591))*vec2(1.25,2.33));
  float edge=min(toe,heel)+.124*noise(P.xz*84.);
  if(edge>.988)discard;
  float striation=smoothstep(.0,.4,sin(sole.y*22.+abs(sole.x)*3.));
  float pressed=.748+.21*smoothstep(.54,.98,edge)+.054*striation+.046*noise(P.xz*43.);
  pixel=vec4(vec3(pressed*.958,pressed*.981,pressed),1.);
  return;
 }
 if(kind==4){
   finish=current(P.xz,v,direct);
 }else if(kind==1 && chapter>=2){
   vec2 p=P.xz;
   float age=texture(wearTex,p*.46).r;
   float drift=noise(p*vec2(.61,.34))+.41*noise(p*3.4)+.2*noise(p*15.7);
   float loam=smoothstep(.49,.94,C.r+.48*(drift-.83)+.6*(age-.57));
   float bank=1.-smoothstep(.02,.42,P.y+.2*(drift-.63));
   float grain=clamp(.83+(age-.59)*.85+drift*.085,.54,1.18);
   vec3 powder=vec3(.722,.792,.876)*grain;
   vec3 stone=vec3(.174,.157,.138)*grain*grain;
   vec3 ground=mix(powder,stone,max(.47*loam,bank));
   if(P.z< -201.){
     vec2 wall=vec2(P.x+P.z*.77,P.y+P.z*.19-P.x*.29);
     float gash=noise(wall*vec2(.57,1.57))+.66*noise(wall*3.12)+.32*noise(wall*7.);
     float cliff=smoothstep(.16,.47,1.-n.y+.32*(gash-.84));
     vec3 granite=vec3(.14,.137,.135)*grain*grain*(.11+gash*gash*.86);
     ground=mix(ground,granite,cliff*(1.-smoothstep(-207.,-201.,P.z)));
   }
   float contact=.74*exp(-3.8*length(p-actors.xy))+.55*exp(-3.51*length(p-actors.zw));
   if(chapter>=3) {
     for(int i=0;i<3;i++) {
       vec3 c=contacts[i];
       if(c.z>0.)contact+=.63*exp(-c.z*length(p-c.xy));
     }
   }
   finish=sqrt(ground*(ambient*.825+sunlight*direct*slope*1.39))*(.8+.2*shade)*(1.-min(.83,contact));
   finish+=lantern*.62;
 }else if(kind==1){
  vec2 p=P.xz;

  float grain=texture(wearTex,p*.438).r-.596;
  float textureBreak=noise(p*2.36)*.11+noise(p*9.)*.068+grain*.21;
  float jitter=noise(p*.625)*.32+textureBreak;
  float drift=noise(p*vec2(.143,.422)+jitter*.85)*.59+noise(p*vec2(.037,.12))*.41;
  float crack=length(p-vec2(1.,-45.));
  float thin=1.-smoothstep(6.8,9.2,crack+1.5*jitter);
  float coast=max(max(abs(p.x+2.)-25.,-p.y-54.),p.y-11.);
  float snow=smoothstep(.649,.855,drift+.28*jitter+.085*smoothstep(8.,38.,d)+clamp((coast+2.)*.125,0.,.94))*(1.-thin);
  vec3 a=texture(iceTex,p*.113+jitter*.024).rgb;
  vec3 b=texture(iceTex,(p*mat2(.81,.59,-.59,.81))*.043).rgb;
  vec3 iceColor=(a*.65+b*.35)*vec3(.645,.666,.72);
  iceColor*=1.-thin*.65;
  if(thin>0.)iceColor+=max(0.,a.r-.52)*vec3(.64,.8,1.2);
  vec3 r=reflect(-v,n);
  vec2 ripple=vec2(noise(p*vec2(4.,9.))-.5,jitter-.24+grain*.7);
  r.y+=.022*(a.r-.25)+.017*ripple.y;
  float reflection=.072+.613*pow(1.-max(0.,v.y),3.);
  vec3 reflectedSky=sky(normalize(r));
  if(hasReflection==1){
    vec2 coord=gl_FragCoord.xy/size+ripple*vec2(.007,.042);
    vec4 local=texture(iceMirror,coord);
    reflectedSky=reflectedSky*(1.-local.a)+local.rgb*vec3(.93,.987,1.);
    reflection+=.12*local.a;
  }
  vec3 ice=mix(iceColor,reflectedSky,reflection);
  float spec=pow(max(dot(r,light),0.),95.)*.84;
  ice+=sunlight*spec*direct;
  ice*=mix(vec3(.74,.776,.84),vec3(1.16,1.05,.98),direct);
  vec3 powder=sqrt(vec3(.79,.81,.86)*(ambient*.87+sunlight*direct*slope*.91));
  float wind=noise(p*vec2(1.4,6.8)+drift*3.)+.45*noise(p*vec2(7.,26.));
  powder*=.76+.24*jitter+.09*b.r+.37*grain+.071*a.g+.064*wind;
  finish=mix(ice,powder,snow);
  float ao=1.-.69*exp(-3.8*length((p-actors.xy)*vec2(1.2,1.)))-.62*exp(-3.61*length(p-actors.zw));
  vec2 rel=p-wreckPos.xz;
  float wreckShade=exp(-length(mat2(.515,.857,-.857,.515)*rel*vec2(.89,.38)));
  finish*=ao*(1.-.72*wreckShade)*(.74+.26*shade);
  finish+=lantern*.58;
 }else{
  vec3 reflected=reflect(-v,n);
  float rim=pow(clamp(1.-dot(v,n),.0,1.),3.);
  float spec=pow(max(0.,dot(n,normalize(light+v))),mix(128.,8.,rough))*(1.-rough)*direct;
  vec2 plane=rest.xz+rest.y*vec2(.69,.916);
  float detail=noise(plane*81.);
  vec3 lightMix=ambient*.77+sunlight*slope*direct;
  vec3 sheen=spec*sunlight*.42+vec3(.093,.135,.21)*rim*(1.-rough*.874)+sunlight*rim*direct*slope*.184;
  if(material==1){
    vec3 skin=eyelid(texture(faceTex,uv).rgb,uv);
    albedo*=pow(skin,vec3(2.15));
    // Warm wrapped light through the hood keeps skin detail in the shade.
    lightMix=vec3(.5,.505,.522)+.55*ambient+vec3(.37,.236,.172)*max(0.,.47+.53*dot(n,light))*(.36+.64*direct);
    sheen*=.12;
  }else if(wild==1 && material==2){
    float strand=noise(uv*vec2(665.,855.));
    float pelt=dot(texture(coatTex,uv).rgb,vec3(.2,.7,.1));
    float mantle=smoothstep(.35,.63,rest.y) * (1.-smoothstep(.28,.62,rest.z));
    float salt=clamp(.56*pelt+.17*strand+.19*albedo.r+.14*max(0.,-rest.y+.59)-.18*mantle,0.,1.);
    albedo=mix(vec3(.038,.036,.032),vec3(.61,.596,.56),salt*salt);
    lightMix=ambient*.98+sunlight*(.09+.65*slope)*direct;
    sheen*=.22;
  }else if(material==2){
    vec3 fur=pow(texture(coatTex,uv).rgb,vec3(2.2));
    albedo=mix(albedo,fur,.58);
    // The face and ruff need considerably more texels than the flanks.
    float x=abs(rest.x),y=rest.y,z=rest.z;
    float face=smoothstep(.402,.53,z)*smoothstep(.60,.728,y);
    float white=smoothstep(.59,.709,z);
    float temple=1.-smoothstep(.111,.151,x);
    float bridge=max(0.,z-.609);
    vec2 atlas=vec2(638.+rest.x*(3140.+3100.*max(0.,.595-z)),575.-(y-.803)*3560.+1590.*bridge);
    float ear=smoothstep(.872,.908,y);
    vec2 ears=vec2(633.+sign(rest.x)*(370.+(x-.064)*2880.),387.-(y-.858)*2580.);
    vec2 spot=atlas;
    float trim=1.-smoothstep(448.,486.,abs(spot.x-636.));
    vec2 eye=vec2((abs(atlas.x-638.)-178.)/57.,(atlas.y-576.)/42.);
    float clearEye=smoothstep(.945,1.39,length(eye));
    float avoidNose=1.-(1.-smoothstep(92.,138.,abs(atlas.x-640.)))*smoothstep(781.,854.,atlas.y);
    float avoidChin=1.-smoothstep(977.,1040.,atlas.y);
    vec3 faceCoat=pow(texture(maskTex,clamp(spot/1254.,.016,.984)).rgb,vec3(2.2));
    faceCoat=mix(faceCoat,pow(texture(maskTex,clamp(ears/1254.,.025,.98)).rgb,vec3(2.2)),ear);
    float pattern=face*temple*clearEye*avoidNose*avoidChin*trim*(1.-.64*white);
    pattern*=1.-.963*smoothstep(.867,.916,y)*smoothstep(.0,.034,abs(z-.496));
    albedo=mix(albedo,faceCoat,pattern*.922);
    vec2 orbital=vec2((x-.053)/.026,(y-.804-(x-.053)*.10)/.016);
    float lidRim=(1.-smoothstep(.51,1.27,length(orbital)))*smoothstep(.539,.574,z);
    albedo*=1.-.84*lidRim;
    float flews=(1.-smoothstep(.693,.743,y))*smoothstep(.569,.647,z);
    float dots=noise(vec2(y*397.+49.*x,(z+x)*335.));
    albedo*=1.-.36*smoothstep(.74,1.,dots)*flews;
    albedo*=1.-.23*smoothstep(.872,.933,y);
    float ruff=smoothstep(.3,.434,z)*(1.-smoothstep(.5,.592,z))*smoothstep(.46,.667,y);
    vec2 bib=vec2(633.+rest.x*2760.,1100.+(0.72-y)*660.+74.*sin(rest.z*14.))/1254.;
    vec3 down=texture(maskTex,clamp(bib,.022,.989)).rgb;
    albedo=mix(albedo,pow(down,vec3(2.2)),.32*ruff*(1.-face));
    float strand=noise(uv*vec2(623.,1318.));
    albedo*=.86+.275*strand;
    float neck=smoothstep(.314,.404,z)*(1.-smoothstep(.511,.567,z))*smoothstep(.441,.576,y)*(1.-smoothstep(.657,.744,y));
    float wrapLight=.109+.683*slope;
    wrapLight=mix(wrapLight,.265+.46*abs(dot(normalize(N),light)),neck*.68);
    lightMix=ambient*1.038+sunlight*wrapLight*(.19+.81*direct);
    sheen*=.31;
    sheen+=rim*(.017+.058*slope*direct)*vec3(1.,.87,.72);
  }else if(material==12){
    // The iris lives in the rotating globe. Corneal reflections respond to
    // the camera and sky, independently of the iris and pupil.
    vec2 q=(uv-.5)*2.;
    float r=length(q), az=atan(q.y,q.x);
    float lines=noise(vec2(az*43.,r*8.))+.52*noise(vec2(az*148.,r*13.));
    float fiber=smoothstep(.02,1.25,lines);
    float shadow=1.-smoothstep(-.16,.3,q.y);
    vec3 amber=mix(vec3(.116,.042,.017),vec3(.263,.114,.041),fiber);
    amber*=(.25+.77*shadow)*(.66+.39*smoothstep(.27,.36,r));
    float pupil=.321+.017*sin(.56*time)+.02*dusk;
    albedo=mix(vec3(.003,.0019,.0026),amber,smoothstep(pupil-.013,pupil+.017,r));
    albedo=mix(albedo,vec3(.014,.009,.008),smoothstep(.454,.556,r));
    albedo=mix(albedo,vec3(.127,.097,.080),smoothstep(.603,.738,r))*(1.-.68*smoothstep(.73,1.,r));
    float skyLight=smoothstep(.0,.24,reflected.y)*(1.-smoothstep(.76,1.,reflected.y));
    float glint=pow(max(dot(reflected,normalize(vec3(-.55,.77,-.18))),0.),136.);
    float catchlight=pow(max(dot(reflected,light),0.),145.);
    float horizon=pow(max(0.,dot(reflected,normalize(v+vec3(.14,.34,.07)))),62.);
    sheen=vec3(.70,.88,1.)*(.081*skyLight+.61*horizon+.87*glint)+sunlight*catchlight*.95;
    sheen*=1.-smoothstep(.56,.95,r);
    vec2 spot=q-vec2(.104,-.159)+.128*vec2(v.x+v.z,v.y);
    sheen+=vec3(.79,.89,1.)*(1.-smoothstep(.021,.071,length(spot)));
    lightMix=vec3(.65,.621,.61)+sunlight*slope*direct*.4;
  }else if(material==13){
    float grain=noise(vec2(rest.x*933.,rest.y*846.+rest.z*531.));
    float nose=smoothstep(.682,.713,rest.z);
    albedo*=.7+.64*grain;
    lightMix=ambient*.896+sunlight*direct*slope*.64;
    sheen=vec3(.86,.905,1.)*(.004+.045*max(0.,reflected.y)+.26*spec)*(.21+1.42*grain)*nose;
    sheen+=vec3(.008,.014,.018)*rim;
  }else if(material==14){
    float wet=pow(max(dot(n,normalize(v+vec3(.0,1.,.0))),0.),42.);
    albedo*=.89+.20*noise(plane*834.);
    lightMix=ambient+sunlight*direct*slope*.65;
    sheen=vec3(.083,.081,.078)*wet+.033*rim;
  }else if(material==3||material==4){
    float grit=texture(wearTex,uv*.66).r;
    float weave=noise(uv*vec2(197.,107.));
    albedo*=clamp(1.+(grit-.628)*1.92+(weave-.5)*.18,.38,1.6);
    sheen*=.39;
    if(material==4)lightMix*=.82;
    lightMix+=.078;
  }else if(material>=5&&material<=10){
    float chip=texture(wearTex,uv).r;
    float grime=texture(wearTex,uv*.43+vec2(.572,.274)).r;
    float wear=clamp((chip-.609)*2.41+(grime-.632)*1.81,-.67,.43);
    albedo*=1.+wear;
    if(material==5){
      albedo=mix(albedo,vec3(.23,.22,.202),.55*smoothstep(.158,.29,abs(chip-.584)));
      sheen+=vec3(.053,.067,.078)*(.8+wear)*rim;
    }
    if(material==7) sheen+=pow(sky(reflected),vec3(2.2))*(.12+rim*.65)*(.94+.53*wear);
    if(material==6||material==10)sheen+=pow(sky(reflected),vec3(2.2))*(.116+rim*.26);
  }else if(material==11){
    sheen*=.11;
    sheen+=vec3(.021,.024,.03)*pow(max(0.,reflected.y),3.);
  }else if(material==15){
    // Short, dark fur on the socket gives way to the wet edge of the lid.
    float rimHair=smoothstep(.005,.071,albedo.r);
    vec2 tufts=vec2(.268+ (abs(rest.x)-.054)*4.,.39+(.809-rest.y)*4.);
    vec3 pigment=pow(texture(maskTex,tufts).rgb,vec3(2.2));
    albedo=mix(albedo*.78,pigment,rimHair*.76);
    lightMix=ambient+sunlight*direct*slope*.56;
    sheen*=.059;
  }else if(kind==6){
    vec2 atlas=rest.xy+vec2(.67,.31)*rest.z;
    float fur=noise(atlas*vec2(267.,86.));
    float fleck=texture(wearTex,atlas*.67).r;
    albedo*=clamp(.92+.41*(fur-.5)+.51*(fleck-.5),.68,1.25);
    lightMix+=vec3(.09,.072,.055);
    sheen*=.35;
  }else if(kind==5){
    float weathering=texture(wearTex,(P.xz+vec2(.65,.34)*P.y)*.52).r;
    vec2 grain=vec2(P.x+P.z,P.y)*vec2(35.,2.);
    if(abs(n.y)>.52)grain=P.xz*vec2(3.,37.);
    float fiber=noise(grain);
    albedo*=clamp(.91+1.84*(weathering-.59)+.4*(fiber-.5),.37,1.35);
    lightMix+=vec3(.092,.073,.055);
    sheen*=.18;
  }else if(kind==2){
    float rock=texture(wearTex,plane*.7).r;
    float cap=smoothstep(.51,.72,n.y+.275*(noise(plane*5.)-.5)+.49*(rock-.61));
    albedo=mix(min(albedo,vec3(.19,.18,.165)),vec3(.76,.81,.87),cap);
    albedo*=clamp(.94+(rock-.61)*2.73+(noise(plane*11.)-.5)*.33,.23,1.46);
    if(albedo.r>.26)albedo*=.91+.18*detail;
  }else if(rough<.38) sheen+=sky(reflected)*(.17+rim*.36)*(1.-rough);
  vec3 linear=albedo*(lightMix*(.93+.12*detail)+lantern*(1.+dusk*4.))+sheen;
  finish=sqrt(max(linear,vec3(.0)));
  if(kind==5 && C.r>2.) {
   float pulse=C.r>3.?smoothstep(.4,.86,sin(time*3.1)):1.;
   finish=mix(finish*.18,vec3(1.,C.gb)*(1.23+dusk*1.7),pulse);
  }
 }
 float haze=snowFog(d,P);
 vec3 mist=snowTint();
 if(chapter>=2) {
   float glow=pow(max(0.,dot(-v,light)),7.);
   float snow=chapter==2?0.:smoothstep(.25,.83,storm);
   mist=mix(mix(vec3(.605,.689,.761),vec3(1.,.818,.618),glow*.83),mist,snow);
   haze=clamp(haze+glow*.125*smoothstep(1.,25.,d),0.,1.);
   if(chapter==2)haze=max(haze,(1.-smoothstep(-7.,8.,P.y))*(1.-smoothstep(-226.,-207.,P.z)));
   if(chapter>=3)haze=max(haze,(1.-smoothstep(-23.,-6.,P.y-eye.y))*smoothstep(8.,35.,d));
 }
 finish=mix(finish,mist,clamp(haze,0.,.95));
 pixel=vec4(grade(finish,gl_FragCoord.xy/size),1.);
}
`
export const fleckVertex = `#version 300 es
precision highp float;
uniform mat4 viewProjection;
uniform vec3 eye,source;
uniform float time,screen,storm;
uniform highp int style,chapter;
out vec4 color;
flat out float grainSeed;
flat out vec2 trail;
float h(float t){return fract(sin(t*17.391+3.23)*4537.15);}
void main(){
 float i=float(gl_VertexID);
 float a=h(i+5.),b=h(i+7.),c=h(i+23.);
 grainSeed=a;
 trail=vec2(0.);
 vec3 p;
 float radius;
 if(style==0){
  vec3 start=vec3(a,b,c)*vec3(24.,13.,24.);
  float gale=chapter>=3?smoothstep(.46,.94,storm):0.;
  vec3 velocity=vec3(-1.37-storm*2.2-gale*(2.+b*3.3),-.7-a*.9,.29);
  vec3 offset=time*velocity+vec3(sin(time+c*10.)*.42,0.,0.);
  p=eye+mod(start+offset-eye,vec3(24.,13.,24.))-vec3(12.,6.5,12.);
  float d=distance(eye,p);
  color=vec4(.91,.953,1.,(.3+.41*a)*(1.-smoothstep(8.,12.,d))*smoothstep(.36,1.1,d));
  vec2 across=(viewProjection*vec4(velocity,0.)).xy;
  trail=gale*across/max(.001,length(across));
  radius=(.006+.018*b)*(1.+1.04*gale);
 }else if(style==1||style==4){
  float f=fract(b+time*(.09+c*.065));
  float k=style==1?1.:.35;
  p=source+vec3((a-.5)*(1.2+f*2.)-f*f*7.,f*7.,(c-.5)*1.8+sin(f*5.)*.35)*k;
  color=vec4(mix(vec3(.19,.203,.222),vec3(.59,.63,.68),f),.073*sin(f*3.14));
  radius=(1.+f*2.34)*k;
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
  color=vec4(.84,.88,.95,.045*sin(f*3.14)*(1.-f));
  radius=.10+f*.37;
 }
 gl_Position=viewProjection*vec4(p,1.);
 gl_PointSize=clamp(radius*screen/max(.1,gl_Position.w),1.15,220.);
}`
export const fleckFragment = `#version 300 es
precision highp float;
in vec4 color;
flat in float grainSeed;
flat in vec2 trail;
uniform highp int style;
uniform sampler2D turbulence;
out vec4 pixel;
void main(){
 vec2 local=gl_PointCoord-.5;
 float lateral=dot(local,trail.yx);
 float a=sqrt(dot(local,local)+5.9*lateral*lateral);
 if(style==1||style==4||style==5||style==2){
   vec2 uv=gl_PointCoord*vec2(.23,.33)+grainSeed;
   float swirl=texture(turbulence,uv).r;
   a+=.59*(swirl-.33);
 }
 pixel=vec4(color.rgb,color.a*(1.-smoothstep(.04,.5,a)));
}`

export const leafVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 atlas;
uniform mat4 viewProjection;
uniform float time,storm;
uniform highp int branches;
out vec3 P,leaf;
out float shade;
void main(){
  P=position;
  float tip=branches==1?atlas.x:1.-atlas.y;
  float gust=sin(time*1.52+.58*P.z)+.39*sin(time*3.13+.26*P.x);
  float force=(.032+.053*storm)*gust*tip;
  P.x+=force;
  if(branches==1)P.y+=force*.52;
  leaf=atlas;
  shade=branches==1?.92+.26*dot(normal,vec3(.78,.37,-.485)):.58+.4*tip;
  gl_Position=viewProjection*vec4(P,1.);
}`
export const canopyFragment = `#version 300 es
precision highp float;
in vec3 leaf;
uniform sampler2D needles;
void main(){
  if(texture(needles,leaf.xy).a<.52)discard;
}`
export const leafFragment =
  `#version 300 es
precision highp float;
in vec3 P,leaf;
in float shade;
out vec4 pixel;
uniform sampler2D needles;
uniform highp int branches;
` +
  world +
  `
void main(){
  vec4 color=texture(needles,leaf.xy);
  if(color.a<(branches==2?.29:.437))discard;
  float d=distance(P,eye);
  float haze=snowFog(d,P);
  vec3 mist=snowTint();
  vec3 needlesRGB=color.rgb*vec3(.925,.94,1.07)*shade*leaf.z;
  needlesRGB+=vec3(.014,.023,.04);
  if(branches==2)needlesRGB*=vec3(.84,.96,1.09);
  float backlight=max(0.,dot(normalize(P-eye),light));
  needlesRGB+=vec3(.19,.106,.047)*pow(backlight,5.)*(.38+.62*shade);
  if(chapter>=2){
    float glow=pow(backlight,7.)*(1.-storm*.76);
    float snow=chapter==2?0.:smoothstep(.25,.83,storm);
    mist=mix(mix(vec3(.605,.689,.761),vec3(1.,.818,.618),glow*.83),mist,snow);
    haze+=glow*.125*smoothstep(1.,25.,d);
    needlesRGB*=vec3(.983,1.022,.951);
    needlesRGB+=vec3(.23,.158,.06)*glow;
  }
  vec3 c=mix(needlesRGB,mist,clamp(haze,0.,.95));
  pixel=vec4(grade(c,vec2(.5)),1.);
}`

// Inverse-depth lens blur. Reject nearer samples to keep the silhouette in focus.
export const lensFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D frameTexture;
uniform highp sampler2D depthTexture;
uniform vec2 size;
uniform float focalDistance,strength;
out vec4 pixel;
float depth(vec2 at){
  const float near=.045,far=380.;
  return near*far/(far-texture(depthTexture,at).r*(far-near));
}
void main(){
  vec3 center=texture(frameTexture,uv).rgb;
  float z=depth(uv);
  float coc=clamp((abs(1.-focalDistance/z)-.094)*1.42,0.,1.);
  vec2 stepUV=1./size;
  vec3 sum=center*center;
  float weight=1.;
  if(coc<.025){
    for(int i=0;i<4;i++){
      vec3 c=texture(frameTexture,uv+(vec2(i&1,i>>1)-.5)*stepUV).rgb;
      sum+=c*c*.42;
      weight+=.42;
    }
  }else{
    vec2 dir=vec2(.68,.731);
    mat2 turn=mat2(-.737369,.67549,-.67549,-.737369);
    for(int i=0;i<28;i++){
      vec2 q=uv+dir*stepUV*(.64+strength*size.y*coc)*sqrt((float(i)+.5)/28.);
      vec3 c=texture(frameTexture,q).rgb;
      float mask=smoothstep(.73,.96,depth(q)/min(z,focalDistance*1.8));
      sum+=c*c*mask;
      weight+=mask;
      dir=turn*dir;
    }
  }
  vec3 color=sqrt(sum/weight);
  color=mix(color,color*vec3(.95,.99,1.04),coc*.61);
  pixel=vec4(color*(1.-.4*dot(uv-.5,uv-.5)),1.);
}`
