import{At as e,C as t,I as n,Jt as r,M as i,Mt as a,Rt as o,Zt as s,_t as c,a as l,at as u,b as d,d as f,f as p,g as m,i as h,it as g,j as _,jt as v,k as y,lt as b,m as x,p as S,qt as C,tt as w,u as T,v as E,wt as D,yt as O}from"./terrain-511jtI3A.js";var k=class e extends u{constructor(){let t=e.SkyShader,n=new a({name:t.name,uniforms:r.clone(t.uniforms),vertexShader:t.vertexShader,fragmentShader:t.fragmentShader,side:1,depthWrite:!1});super(new T(1,1,1),n),this.isSky=!0}};k.SkyShader={name:`SkyShader`,uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new s},cloudScale:{value:2e-4},cloudSpeed:{value:2e-5},cloudCoverage:{value:.4},cloudDensity:{value:.4},cloudElevation:{value:.5},showSunDisc:{value:1},time:{value:0}},vertexShader:`
		uniform vec3 sunPosition;
		uniform float rayleigh;
		uniform float turbidity;
		uniform float mieCoefficient;

		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		// constants for atmospheric scattering
		const float e = 2.71828182845904523536028747135266249775724709369995957;
		const float pi = 3.141592653589793238462643383279502884197169;

		// wavelength of used primaries, according to preetham
		const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
		// this pre-calculation replaces older TotalRayleigh(vec3 lambda) function:
		// (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
		const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );

		// mie stuff
		// K coefficient for the primaries
		const float v = 4.0;
		const vec3 K = vec3( 0.686, 0.678, 0.666 );
		// MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
		const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );

		// earth shadow hack
		// cutoffAngle = pi / 1.95;
		const float cutoffAngle = 1.6110731556870734;
		const float steepness = 1.5;
		const float EE = 1000.0;

		float sunIntensity( float zenithAngleCos ) {
			zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
			return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
		}

		vec3 totalMie( float T ) {
			float c = ( 0.2 * T ) * 10E-18;
			return 0.434 * c * MieConst;
		}

		void main() {

			vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
			vWorldPosition = worldPosition.xyz;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			gl_Position.z = gl_Position.w; // set z to camera.far

			vSunDirection = normalize( sunPosition );

			vSunE = sunIntensity( vSunDirection.y );

			vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );

			float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );

			// extinction (absorption + out scattering)
			// rayleigh coefficients
			vBetaR = totalRayleigh * rayleighCoefficient;

			// mie coefficients
			vBetaM = totalMie( turbidity ) * mieCoefficient;

		}`,fragmentShader:`
		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		uniform float mieDirectionalG;
		uniform float cloudScale;
		uniform float cloudSpeed;
		uniform float cloudCoverage;
		uniform float cloudDensity;
		uniform float cloudElevation;
		uniform float showSunDisc;
		uniform float time;

		// gradient at a lattice corner; sinless hash so every GPU produces the same clouds
		vec2 gradient( vec2 i ) {
			vec3 p = fract( i.xyx * vec3( 0.1031, 0.1030, 0.0973 ) );
			p += dot( p, p.yzx + 33.33 );
			return fract( ( p.xx + p.yz ) * p.zy ) * 2.0 - 1.0;
		}

		// 2D gradient noise: isotropic lobes like Perlin at value-noise cost
		float noise( vec2 p ) {
			vec2 i = floor( p );
			vec2 f = fract( p );
			vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 ); // quintic fade
			float a = dot( gradient( i ), f );
			float b = dot( gradient( i + vec2( 1.0, 0.0 ) ), f - vec2( 1.0, 0.0 ) );
			float c = dot( gradient( i + vec2( 0.0, 1.0 ) ), f - vec2( 0.0, 1.0 ) );
			float d = dot( gradient( i + vec2( 1.0, 1.0 ) ), f - vec2( 1.0, 1.0 ) );
			return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ) * 1.6; // ~[-1,1]
		}

		// fbm; per-octave drift makes clouds billow instead of scrolling as a rigid stamp
		float fbm( vec2 p, float drift ) {
			float result = 0.0;
			float amplitude = 1.0;
			for ( int i = 0; i < 4; i ++ ) {
				result += amplitude * noise( p );
				amplitude *= 0.5;
				p = p * 2.0 + drift;
			}
			return result;
		}

		// constants for atmospheric scattering
		const float pi = 3.141592653589793238462643383279502884197169;

		const float n = 1.0003; // refractive index of air
		const float N = 2.545E25; // number of molecules per unit volume for air at 288.15K and 1013mb (sea level -45 celsius)

		// optical length at zenith for molecules
		const float rayleighZenithLength = 8.4E3;
		const float mieZenithLength = 1.25E3;
		// 66 arc seconds -> degrees, and the cosine of that
		const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;

		// 3.0 / ( 16.0 * pi )
		const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
		// 1.0 / ( 4.0 * pi )
		const float ONE_OVER_FOURPI = 0.07957747154594767;

		float rayleighPhase( float cosTheta ) {
			return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
		}

		float hgPhase( float cosTheta, float g ) {
			float g2 = pow( g, 2.0 );
			float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
			return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
		}

		void main() {

			vec3 direction = normalize( vWorldPosition - cameraPosition );

			// optical length
			// cutoff angle at 90 to avoid singularity in next formula.
			float zenithAngle = acos( max( 0.0, direction.y ) );
			float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
			float sR = rayleighZenithLength * inverse;
			float sM = mieZenithLength * inverse;

			// combined extinction factor
			vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );

			// in scattering
			float cosTheta = dot( direction, vSunDirection );

			float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
			vec3 betaRTheta = vBetaR * rPhase;

			float mPhase = hgPhase( cosTheta, mieDirectionalG );
			vec3 betaMTheta = vBetaM * mPhase;

			vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
			Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - vSunDirection.y, 5.0 ), 0.0, 1.0 ) );

			// nightsky
			float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
			float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
			vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
			vec3 L0 = vec3( 0.1 ) * Fex;

			// composition + solar disc
			float sundisc = clamp( ( cosTheta - sunAngularDiameterCos ) * 50000.0, 0.0, 1.0 ) * showSunDisc;
			vec3 sundiscColor = ( 760.0 * sundisc ) * min( vSunE * Fex, 80.0 );

			vec3 texColor = ( Lin + L0 ) * 0.04 + sundiscColor + vec3( 0.0, 0.0003, 0.00075 );

			// Clouds
			if ( direction.y > 0.0 && cloudCoverage > 0.0 ) {

				// Project to cloud plane (higher elevation = clouds appear lower/closer)
				float elevation = mix( 1.0, 0.1, cloudElevation );
				vec2 cloudUV = direction.xz / ( direction.y * elevation );
				cloudUV *= cloudScale;
				cloudUV += time * cloudSpeed;

				// Cloud density field
				float evolve = time * cloudSpeed * 300.0;
				float cloudNoise = clamp( fbm( cloudUV * 1000.0, evolve ) * 0.7 + 0.5, 0.0, 1.0 );

				// Large-scale coverage variation: clear gaps next to dense banks
				float region = noise( cloudUV * 300.0 ) * 0.37 + 0.5;
				float cov = clamp( cloudCoverage + ( region - 0.5 ) * 0.6, 0.0, 1.0 );

				// Carve clouds where noise rises above the coverage level
				float threshold = 1.0 - cov;
				float cloudMask = smoothstep( threshold, threshold + 0.3, cloudNoise );

				// Fade clouds near horizon (adjusted by elevation)
				float horizonFade = smoothstep( 0.0, 0.03 + 0.06 * cloudElevation, direction.y );
				cloudMask *= horizonFade;

				// Cloud lighting from the sky's own radiance
				float dayFactor = smoothstep( -0.08, 0.3, vSunDirection.y );
				vec3 sunColor = vSunE * Fex * 0.22 * 0.04; // 0.22 ~ albedo/pi, 0.04 = exposure; the aerial composite adds the eye-leg extinction
				vec3 skyAmbient = Lin * 0.04 + vec3( 0.0, 0.0003, 0.00075 );

				// Beer-powder self-shadow from the sampled density
				float depth = max( 0.0, cloudNoise - threshold );
				float beer = exp( depth * -4.0 );
				float powder = 1.0 - beer * beer; // beer*beer == exp(-8*depth)
				float shade = mix( 0.45, 1.0, clamp( beer * powder * 2.6, 0.0, 1.0 ) ); // 2.6 = 1/0.385, normalizes beer*powder peak to 1

				// Henyey-Greenstein forward lobe ( g = 0.7 ): silver lining on rims toward the sun
				float silver = clamp( 0.51 / pow( 1.49 - cosTheta * 1.4, 1.5 ), 0.0, 3.0 ); // 0.51=1-g^2, 1.49=1+g^2, 1.4=2g
				float edge = cloudMask * ( 1.0 - cloudMask ) * 4.0;

				vec3 cloudColor = skyAmbient + sunColor * shade;
				cloudColor += sunColor * silver * edge * 0.6;
				cloudColor *= max( dayFactor, 0.03 );

				// Cloud opacity via Beer's law: density sets how solid the clouds get
				float alpha = ( 1.0 - exp( depth * cloudDensity * -12.0 ) ) * horizonFade;

				// Occlude the sun disc/glow behind opaque cloud
				texColor -= L0 * 0.04 * alpha;

				// Composite through the atmosphere so distant clouds dissolve into haze
				vec3 cloudAerial = mix( texColor, cloudColor, Fex );
				texColor = mix( texColor, cloudAerial, alpha );

			}

			gl_FragColor = vec4( texColor, 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};function A(n,{water:r=!0,shadows:a=!0,logDepth:o=!1}={}){let d=new l({antialias:!0,powerPreference:`high-performance`,logarithmicDepthBuffer:o});d.setPixelRatio(Math.min(devicePixelRatio,2)),d.setSize(n.clientWidth,n.clientHeight),d.outputColorSpace=e,d.toneMapping=4,d.toneMappingExposure=.55,d.shadowMap.enabled=a,d.shadowMap.type=2,n.appendChild(d.domElement);let f=new v,p=new c(58,n.clientWidth/n.clientHeight,.3,3e4),m=new s().setFromSphericalCoords(1,w.degToRad(38),w.degToRad(150)),g=new k;g.scale.setScalar(2e4);let _=g.material.uniforms;_.turbidity.value=4,_.rayleigh.value=1.2,_.mieCoefficient.value=.004,_.mieDirectionalG.value=.8,_.sunPosition.value.copy(m),f.add(g);let x=new h(d),S=new v;S.add(g.clone()),f.environment=x.fromScene(S).texture,f.environmentIntensity=.3,f.add(new i(0xdfefff,5919286,.6));let C=new t(0xfff1dc,3.2);if(C.castShadow=a,C.shadow.mapSize.set(4096,4096),Object.assign(C.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:1,far:3e3}),C.shadow.bias=-3e-4,C.shadow.normalBias=.4,f.add(C,C.target),f.fog=new y(0xc4dcec,700,5e3),r){let e=new u(new O(4e4,4e4),new b({color:875902,roughness:.08,metalness:.25,transparent:!0,opacity:.85}));e.rotation.x=-Math.PI/2,e.receiveShadow=!0,f.add(e)}return addEventListener(`resize`,()=>{let e=n.clientWidth,t=n.clientHeight;d.setSize(e,t),p.aspect=e/t,p.updateProjectionMatrix()}),{renderer:d,scene:f,camera:p,sun:C,follow:e=>{C.target.position.copy(e),C.position.copy(e).addScaledVector(m,1200)}}}function j(e,t=!1){let n=e[0].index!==null,r=new Set(Object.keys(e[0].attributes)),i=new Set(Object.keys(e[0].morphAttributes)),a={},o={},s=e[0].morphTargetsRelative,c=new p;c.morphTargetsRelative=s;let l=0;for(let u=0;u<e.length;++u){let d=e[u],f=0,p=0;if(n!==(d.index!==null))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.`),null;for(let e in d.attributes){if(!r.has(e))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure "`+e+`" attribute exists among all geometries, or in none of them.`),null;a[e]===void 0&&(a[e]=[]),a[e].push(d.attributes[e]),f++}if(f!==r.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of attributes.`),null;if(s!==d.morphTargetsRelative)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. .morphTargetsRelative must be consistent throughout all geometries.`),null;for(let t in d.morphAttributes){if(!i.has(t))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`.  .morphAttributes must be consistent throughout all geometries.`),null;if(d.morphAttributes[t].length!==e[0].morphAttributes[t].length)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have the same number of morph targets for the "`+t+`" morph attribute.`),null;o[t]===void 0&&(o[t]=[]),o[t].push(d.morphAttributes[t]),p++}if(p!==i.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of morph attributes.`),null;if(t){let e;if(n)e=d.index.count;else if(d.attributes.position!==void 0)e=d.attributes.position.count;else return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. The geometry must have either an index or a position attribute`),null;c.addGroup(l,e,u),l+=e}}if(n){let t=0,n=[];for(let r=0;r<e.length;++r){let i=e[r].index;for(let e=0;e<i.count;++e)n.push(i.getX(e)+t);t+=e[r].attributes.position.count}c.setIndex(n)}for(let e in a){let t=M(a[e]);if(!t)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` attribute.`),null;c.setAttribute(e,t)}for(let e in o){let t=o[e][0].length;if(t!==0){c.morphAttributes=c.morphAttributes||{},c.morphAttributes[e]=[];for(let n=0;n<t;++n){let t=[];for(let r=0;r<o[e].length;++r)t.push(o[e][r][n]);let r=M(t);if(!r)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` morphAttribute.`),null;c.morphAttributes[e].push(r)}}}return c}function M(e){let t,n,r,i=-1,a=0;for(let o=0;o<e.length;++o){let s=e[o];if(t===void 0&&(t=s.array.constructor),t!==s.array.constructor)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.`),null;if(n===void 0&&(n=s.itemSize),n!==s.itemSize)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.`),null;if(r===void 0&&(r=s.normalized),r!==s.normalized)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.`),null;if(i===-1&&(i=s.gpuType),i!==s.gpuType)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.`),null;a+=s.count*n}let o=new t(a),s=new f(o,n,r),c=0;for(let t=0;t<e.length;++t){let r=e[t];if(r.isInterleavedBufferAttribute){let e=c/n;for(let t=0,i=r.count;t<i;t++)for(let i=0;i<n;i++){let n=r.getComponent(t,i);s.setComponent(t+e,i,n)}}else o.set(r.array,c);c+=r.count*n}return i!==void 0&&(s.gpuType=i),s}function N(e){let t=0;for(let n in e.attributes){let r=e.getAttribute(n);t+=r.count*r.itemSize*r.array.BYTES_PER_ELEMENT}let n=e.getIndex();return t+=n?n.count*n.itemSize*n.array.BYTES_PER_ELEMENT:0}function P(e,t){if(t===0)return console.warn(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.`),e;if(t===2||t===1){let n=e.getIndex();if(n===null){let t=[],r=e.getAttribute(`position`);if(r!==void 0){for(let e=0;e<r.count;e++)t.push(e);e.setIndex(t),n=e.getIndex()}else return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.`),e}let r=n.count-2,i=[];if(t===2)for(let e=1;e<=r;e++)i.push(n.getX(0)),i.push(n.getX(e)),i.push(n.getX(e+1));else for(let e=0;e<r;e++)e%2==0?(i.push(n.getX(e)),i.push(n.getX(e+1)),i.push(n.getX(e+2))):(i.push(n.getX(e+2)),i.push(n.getX(e+1)),i.push(n.getX(e)));return i.length/3!==r&&console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.`),e.setIndex(i),e.clearGroups(),e}return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:`,t),e}var F=[0xf1c7a5,0xd9a47e,0xb97c55,9263675,0xe7b993];function I(t){let n=document.createElement(`canvas`);n.width=128,n.height=96;let r=n.getContext(`2d`);r.fillStyle=`#ffffff`,r.fillRect(0,0,128,96),r.fillStyle=`#d6332b`,r.fillRect(0,0,128,18),r.fillStyle=`#111`,r.font=`bold 56px system-ui, sans-serif`,r.textAlign=`center`,r.textBaseline=`middle`,r.fillText(String(t),64,58);let i=new S(n);return i.colorSpace=e,i}function L({suit:e=2060241,accent:t=0xffffff,skin:n,shoe:r=0xff5a36,num:i=1,scale:a=1,visor:s=!0}={}){n??=F[i%F.length];let c=(e,t=.6)=>new b({color:e,roughness:t}),l=c(e,.45),f=c(t,.5),p=c(n,.7),m=c(r,.5),h=c(1776415,.6),g=(e,t,n)=>{let r=new u(new x(e,t,6,12),n);return r.castShadow=!0,r},v=(e,t,n)=>{let r=new _,i=g(e,t,n);return i.position.y=-t/2-e*.4,r.add(i),r.userData.len=t+e*.8,r},y=new _,S=new _;y.add(S);let w=.95;S.position.y=w;let E=g(.13,.12,l);E.rotation.z=Math.PI/2,S.add(E);let D=new _;D.position.y=.05,S.add(D);let k=g(.16,.36,l);k.position.y=.3,k.scale.set(1,1,.72),D.add(k);let A=new u(new d(.163,.163,.06,16,1,!0),f);A.position.y=.36,A.scale.set(1,1,.72),D.add(A);let j=new u(new O(.2,.15),new b({map:I(i),roughness:.8}));j.position.set(0,.26,.122),D.add(j);let M=g(.05,.06,p);M.position.y=.62,D.add(M);let N=new u(new o(.115,20,16),p);if(N.position.y=.76,N.scale.set(.92,1.05,1),N.castShadow=!0,D.add(N),s){let e=new u(new C(.112,.02,8,24),f);e.rotation.x=Math.PI/2,e.position.y=.8,D.add(e);let t=new u(new d(.09,.09,.012,20,1,!1,-Math.PI/2,Math.PI),f);t.position.set(0,.8,.09),D.add(t)}let P=new u(new T(.17,.035,.04),h);P.position.set(0,.765,.095),D.add(P);let L=[-1,1].map(e=>{let t=v(.045,.22,p);t.position.set(e*.2,.5,0),D.add(t);let n=v(.04,.2,p);n.position.y=-t.userData.len,t.add(n);let r=new u(new o(.045,10,8),p);r.position.y=-n.userData.len,n.add(r);let i=g(.055,.06,l);return i.position.y=-.05,t.add(i),{shoulder:t,elbow:n,s:e}}),R=[-1,1].map(e=>{let t=v(.075,.36,p);t.position.set(e*.1,-.02,0),S.add(t);let n=g(.085,.14,l);n.position.y=-.1,t.add(n);let r=v(.06,.36,p);r.position.y=-t.userData.len,t.add(r);let i=new _;i.position.y=-r.userData.len,r.add(i);let a=new u(new T(.1,.07,.26),m);a.position.set(0,-.02,.06),a.castShadow=!0,i.add(a);let o=new u(new T(.105,.025,.27),c(0xf4f4f4));return o.position.set(0,-.065,.06),i.add(o),{hip:t,knee:r,ankle:i,s:e}});y.scale.setScalar(a);let z=Math.random()*Math.PI*2,B=(R[0].hip.userData.len+R[0].knee.userData.len)*a;function V(e,t){let n=t<.3?0:2.5+Math.min(.9,(t-2.5)*.25);z+=e*n*Math.PI;let r=Math.min(1,t/4),i=.35+.35*r;for(let e of R){let t=z+(e.s>0?0:Math.PI),n=Math.sin(t),a=Math.cos(t);e.hip.rotation.x=-n*i-.1*r,e.knee.rotation.x=.15+Math.max(0,a)*(.9+.8*r)+Math.max(0,-n)*.25,e.ankle.rotation.x=-.2+Math.max(0,n)*.35}for(let e of L){let t=z+(e.s>0?Math.PI:0);e.shoulder.rotation.x=-Math.sin(t)*(.45+.4*r),e.shoulder.rotation.z=e.s*.12,e.elbow.rotation.x=-1.35-Math.sin(t)*.2}S.position.y=w-.04*r+Math.abs(Math.sin(z))*.06*r,S.rotation.x=.08+.1*r,D.rotation.y=Math.sin(z)*.12*r,E.rotation.y=-Math.sin(z)*.08*r}return V(0,0),{object:y,update:V,legLen:B}}var R=3.25,z=4.5,B=2.6,V=[{pace:3.55,suit:0xe0402b,accent:1118481,shoe:0xffffff,num:12,lane:1},{pace:3.4,suit:1118481,accent:0xffd400,shoe:0xffd400,num:7,lane:2.2},{pace:3.3,suit:952927,accent:0xffffff,shoe:2846207,num:31,lane:1.6},{pace:3.15,suit:0xf28c28,accent:1845828,shoe:1845828,num:58,lane:2.8},{pace:3.05,suit:8207615,accent:0xffffff,shoe:0xff4fa3,num:104,lane:.7},{pace:2.95,suit:0xffffff,accent:0xd6332b,shoe:0xd6332b,num:211,lane:2.5}];function H(e){let t=[e[0]];for(let n=1;n<e.length;n++){let[r,i]=e[n-1],[a,o]=e[n],s=Math.hypot(a-r,o-i),c=Math.max(1,Math.round(s));for(let e=1;e<=c;e++)t.push([r+(a-r)*e/c,i+(o-i)*e/c])}let n=t.map((e,n)=>{let r=0,i=0,a=0;for(let e=Math.max(0,n-8);e<=Math.min(t.length-1,n+8);e++)r+=t[e][0],i+=t[e][1],a++;return[r/a,i/a]}),r=[0];for(let e=1;e<n.length;e++)r.push(r[e-1]+Math.hypot(n[e][0]-n[e-1][0],n[e][1]-n[e-1][1]));let i=r.at(-1);function a(e,t=0){e=Math.max(0,Math.min(i-.001,e));let a=0,o=r.length-1;for(;o-a>1;){let t=a+o>>1;r[t]<=e?a=t:o=t}let s=(e-r[a])/Math.max(1e-6,r[o]-r[a]),c=n[a],l=n[o],u=n[Math.max(0,a-2)],d=n[Math.min(n.length-1,o+2)],f=d[0]-u[0],p=d[1]-u[1],m=Math.hypot(f,p)||1;f/=m,p/=m;let h=-p,g=f;return{x:c[0]+(l[0]-c[0])*s+h*t,z:c[1]+(l[1]-c[1])*s+g*t,dx:f,dz:p}}return{at:a,total:i,pts:n}}function U(t,n,r,i,a,o=`bold 64px system-ui, sans-serif`){let s=document.createElement(`canvas`);s.width=512,s.height=Math.round(r/n*512);let c=s.getContext(`2d`);c.fillStyle=i,c.fillRect(0,0,s.width,s.height),c.fillStyle=a,c.font=o,c.textAlign=`center`,c.textBaseline=`middle`;for(let e=64;c.measureText(t).width>s.width*.92&&e>20;e-=4)c.font=o.replace(/\d+px/,`${e}px`);c.fillText(t,s.width/2,s.height/2);let l=new S(s);return l.colorSpace=e,l.anisotropy=8,new u(new O(n,r),new b({map:l,side:2,roughness:.7}))}function W(e,t=`START · GeoTri · KONA`){let n=new _,r=new b({color:0xd6332b,roughness:.5});for(let t of[-1,1]){let i=new u(new T(.6,5,.6),r);i.position.set(t*(e/2+.4),2.5,0),i.castShadow=!0,n.add(i)}let i=new u(new T(e+1.6,1.1,.5),r);i.position.y=5.2,i.castShadow=!0,n.add(i);for(let r of[1,-1]){let i=U(t,e+1.2,.9,`#d6332b`,`#ffffff`);i.position.set(0,5.2,r*.26),r<0&&(i.rotation.y=Math.PI),n.add(i)}return n}function G(e){let t=new _,n=new u(new d(.05,.05,2.4),new b({color:7829367}));n.position.y=1.2,t.add(n);let r=U(`${e} km`,1.2,.8,`#ffd400`,`#111`);return r.position.y=2.4,t.add(r),t.traverse(e=>e.castShadow=!0),t}function ee(e,t,r=12){let i=Math.floor(e.total/r),a=new E(.16,.7,12);a.translate(0,.35,0);let o=new n(a,new b({color:0xff6a13,roughness:.5}),i),s=new g,c=()=>{for(let n=0;n<i;n++){let i=e.at(n*r+6,0);s.makeTranslation(i.x,t(i.x,i.z,n*r),i.z),o.setMatrixAt(n,s)}o.instanceMatrix.needsUpdate=!0};return c(),o.castShadow=!0,o.userData.replace=c,o}function K(){let e=e=>j(e.map(([e,t,n,r,i=0])=>(e.rotateZ(i),e.translate(t,n,r),e)));return{shirt:e([[new x(.19,.42,4,10),0,1.18,0],[new x(.07,.18,3,6),-.25,1.3,0,.25],[new x(.07,.18,3,6),.25,1.3,0,-.25]]),legs:e([[new x(.085,.62,3,8),-.1,.42,0],[new x(.085,.62,3,8),.1,.42,0]]),skin:e([[new o(.13,12,10),0,1.66,0],[new x(.055,.3,3,6),-.29,.98,0,.12],[new x(.055,.3,3,6),.29,.98,0,-.12]])}}function te(e,t,r,i=[[10,320,.7]],a=()=>!1,o=()=>r){let c=[];for(let[t,n,s]of i)for(let i=t;i<n;i+=1.1)for(let t of[-1,1]){if(Math.random()>=s)continue;let n=e.at(i),l=t*(Math.max(r,o(n.x,n.z))+1.4+Math.random()*1.6),u=e.at(i,l);a(u.x,u.z,`crowd`)||c.push([i,l])}let{shirt:l,legs:u,skin:d}=K(),f=e=>new n(e,new b({roughness:.8}),c.length),p=f(l),h=f(u),v=f(d),y=new g,x=new D,S=new s,C=new s(0,1,0),w=[0xffffff,0xe0402b,2846207,0xffd400,952927,0xff4fa3,2236962,9425919,0xf28c28,0x9b59b6],T=[2306637,3881787,0xc9b18a,5996454,1907997,8019006,0xe8e2d4],E=[0xf1c7a5,0xd9a47e,0xb97c55,9263675,0xe7b993],O=c.map(()=>(Math.random()-.5)*.6),k=c.map(()=>.88+Math.random()*.22),A=()=>c.forEach(([n,r],i)=>{let a=e.at(n,r);x.setFromAxisAngle(C,Math.atan2(Math.sign(r)*a.dz,-Math.sign(r)*a.dx)+O[i]),y.compose(new s(a.x,t(a.x,a.z,n),a.z),x,S.setScalar(k[i])),p.setMatrixAt(i,y),h.setMatrixAt(i,y),v.setMatrixAt(i,y)});A();let j=e=>new m(e[Math.floor(Math.random()*e.length)]);c.forEach((e,t)=>{p.setColorAt(t,j(w)),h.setColorAt(t,j(T)),v.setColorAt(t,j(E))}),p.castShadow=h.castShadow=v.castShadow=!0;let M=new _;return M.add(p,h,v),M.userData.spots=c,M.userData.replace=()=>{A(),p.instanceMatrix.needsUpdate=h.instanceMatrix.needsUpdate=v.instanceMatrix.needsUpdate=!0},M}function ne(){let e=new _,t=new b({color:0xf2f2f2,roughness:.8}),r=new b({color:[2060241,0xd6332b,0xf2a71b][Math.floor(Math.random()*3)],roughness:.7,side:2}),i=new u(new E(4.3,1.2,4,1,!0),r);i.rotation.y=Math.PI/4,i.position.y=3.2,e.add(i);for(let[n,r]of[[-3,-3],[3,-3],[3,3],[-3,3]]){let i=new u(new d(.04,.04,2.6),t);i.position.set(n,1.3,r),e.add(i)}let a=new u(new T(5.5,.06,.8),t);a.position.set(0,.8,2.4),e.add(a);let o=new n(new d(.045,.035,.11,6),new b({color:0xffffff}),40),s=new g;for(let e=0;e<40;e++)s.makeTranslation(-2.6+e%20*.27,.88,2.25+Math.floor(e/20)*.3),o.setMatrixAt(e,s);e.add(o);let c=K(),l=new b({color:0xc8f03c,roughness:.6}),f=[2306637,3881787,5996454,1907997].map(e=>new b({color:e,roughness:.8})),p=[0xf1c7a5,0xd9a47e,0xb97c55,9263675].map(e=>new b({color:e,roughness:.7}));for(let t=0;t<4;t++){let n=new _;n.add(new u(c.shirt,l),new u(c.legs,f[t%4]),new u(c.skin,p[t*3%4])),n.position.set(-2.1+t*1.4,0,1.5),n.rotation.y=(Math.random()-.5)*.5,e.add(n)}return e.traverse(e=>{e.castShadow=!0}),e}function re(e,t,r,i,a=()=>!1,o=()=>r){let c=[];for(let[t,n]of i)for(let i=t;i<n;i+=2.2)for(let t of[-1,1]){let n=e.at(i),s=t*(Math.max(r,o(n.x,n.z))+.6),l=e.at(i,s);a(l.x,l.z,`barrier`)||c.push([i,s])}let l=new T(.05,1.05,2.1);l.translate(0,.55,0);let u=new n(l,new b({color:0x9aa3a8,metalness:.6,roughness:.4,transparent:!0,opacity:.75}),c.length),d=new g,f=new D,p=new s(0,1,0),m=new s(1,1,1);return c.forEach(([n,r],i)=>{let a=e.at(n,r);f.setFromAxisAngle(p,Math.atan2(a.dx,a.dz)),d.compose(new s(a.x,t(a.x,a.z,n),a.z),f,m),u.setMatrixAt(i,d)}),u}var q=e=>{e=Math.max(0,Math.round(e));let t=Math.floor(e/3600),n=Math.floor(e%3600/60),r=e%60;return(t?`${t}:${String(n).padStart(2,`0`)}`:`${n}`)+`:${String(r).padStart(2,`0`)}`},J=e=>e<.5?`–`:q(1e3/e);function ie(e){let t=document.createElement(`div`);t.className=`hud`,t.innerHTML=`
    <div class="tiles">
      <div><span>Distance</span><b data-k="d">0.00 km</b></div>
      <div><span>Pace</span><b data-k="p">–</b></div>
      <div><span>Time</span><b data-k="t">0:00</b></div>
      <div><span>Position</span><b data-k="pos">–</b></div>
    </div>
    <div class="leg" data-k="leg"></div>
    <div class="energy"><span>Energy</span><div class="bar"><i></i></div></div>
    <div class="ctrl">
      <button data-a="cam">Camera: chase</button>
      <select data-a="warp"><option value="1">Time ×1</option><option value="2" selected>Time ×2</option><option value="4">Time ×4</option><option value="8">Time ×8</option><option value="16">Time ×16</option><option value="32">Time ×32</option><option value="64">Time ×64</option></select>
      <span class="hint">Hold Space / ↑ or the Push button to run harder · C = camera</span>
    </div>
    <button class="push" data-a="push">Push</button>
    <div class="overlay" data-k="ov"></div>`,e.appendChild(t);let n=e=>t.querySelector(e);return{el:t,q:n,set(e,t){n(`[data-k="${e}"]`).textContent=t},energy(e){n(`.bar i`).style.width=`${Math.round(e*100)}%`,n(`.bar i`).style.background=e<.2?`#e0402b`:`#5fd17a`}}}function Y(e,t,{root:n=document.body}={}){let{renderer:r,scene:i,camera:a,follow:o}=e,c=H(t.pts),l=t.groundY,u=ie(n),d=[],f=W(t.halfWidth*2,t.startLabel),p=c.at(3);f.position.set(p.x,l(p.x,p.z,3),p.z),f.rotation.y=Math.atan2(p.dx,p.dz),i.add(f),d.push({obj:f,s:3,lat:0});let m=t.blocked||(()=>!1);for(let e=1;e*1e3<c.total;e++){let n=G(e),r=c.at(e*1e3,t.halfWidth+.8);n.position.set(r.x,l(r.x,r.z,e*1e3),r.z),n.rotation.y=Math.atan2(-r.dx,-r.dz),i.add(n),d.push({obj:n,s:e*1e3,lat:t.halfWidth+.8})}if(t.finishLabel){let e=W(t.halfWidth*2,t.finishLabel),n=c.at(c.total-4);e.position.set(n.x,l(n.x,n.z,c.total-4),n.z),e.rotation.y=Math.atan2(n.dx,n.dz),i.add(e),d.push({obj:e,s:c.total-4,lat:0})}let h=[];for(let e=t.aidEvery||1/0;e<c.total-500;e+=t.aidEvery){let n=(e,t)=>[-3,0,3].every(n=>[-2,-1,0,1.5,3].every(r=>{let i=c.at(e+n,t+Math.sign(t)*r);return!m(i.x,i.z,`aid`)})),r=e,a=t.halfWidth+3.4,o=!1;for(;r<e+300&&!o;r+=10)n(r,a)?o=!0:n(r,-a)&&(a=-a,o=!0);if(!o)continue;r-=10;let s=ne(),u=c.at(r,a);s.position.set(u.x,l(u.x,u.z,r),u.z),s.rotation.y=Math.atan2(u.dx,u.dz)+(a>0?Math.PI/2:-Math.PI/2),i.add(s),d.push({obj:s,s:r,lat:a}),h.push([Math.round(r),a>0?`right`:`left`,Math.round(u.x),Math.round(u.z)])}let g=ee(c,l);i.add(g);let _=t.roadEdge||(()=>t.halfWidth),v=te(c,l,t.halfWidth,t.crowd,m,_);i.add(v),t.barriers&&i.add(re(c,l,t.halfWidth,t.barriers,m,_));let y={r:L({suit:2060241,accent:0xffffff,shoe:0xff5a36,num:1}),s:2,v:0,lane:1.3,energy:1},b=V.map((e,t)=>({r:L(e),s:-2-t*1.2+Math.random(),v:0,lane:e.lane,base:e.pace,seed:Math.random()*100})),x=0,S=e=>{x=e,y.s=e+2,b.forEach((t,n)=>t.s=e-2-n*1.2+Math.random())};for(let e of[y,...b])i.add(e.r.object);let C=!1,w=2,T=0,E=0,D=!1,O=!1,k=[`chase`,`tv`,`drone`,`eyes`],A=(e,t)=>{(e.code===`Space`||e.code===`ArrowUp`)&&(C=t,e.preventDefault()),t&&e.code===`KeyC`&&M()};addEventListener(`keydown`,e=>A(e,!0)),addEventListener(`keyup`,e=>A(e,!1));let j=u.q(`[data-a="push"]`);j.addEventListener(`pointerdown`,e=>{e.preventDefault(),C=!0,j.classList.add(`on`)});for(let e of[`pointerup`,`pointercancel`,`pointerleave`])j.addEventListener(e,()=>{C=!1,j.classList.remove(`on`)});u.q(`[data-a="warp"]`).onchange=e=>w=Number(e.target.value);function M(){T=(T+1)%k.length,u.q(`[data-a="cam"]`).textContent=`Camera: ${k[T]}`}u.q(`[data-a="cam"]`).onclick=M;let N=u.q(`[data-k="ov"]`),P=t.legs||[],F=((t.total||c.total)/1e3).toFixed(1);N.innerHTML=`<div class="box"><h2>${t.title||`Run`} · ${F} km</h2>
    <p>${t.intro||``} Hold <b>Space</b> to push, but watch your energy.</p>
    ${P.length?`<label class="startat">Start at <select>${P.map(([e,t],n)=>`<option value="${t}">${(t/1e3).toFixed(1)} km · ${e}</option>`).join(``)}</select></label>`:``}
    <button class="go">Start</button></div>`,N.querySelector(`.startat select`)?.addEventListener(`change`,e=>S(Number(e.target.value))),N.querySelector(`.go`).onclick=()=>{let e=3;N.innerHTML=`<div class="count">${e}</div>`;let t=setInterval(()=>{e--,e>0?N.innerHTML=`<div class="count">${e}</div>`:(clearInterval(t),N.innerHTML=``,D=!0)},700)};let I=new s,U=new s,K=new s,Y=new s,X=!1;function ae(e,t){let n=c.at(e.s,e.lane),r=l(n.x,n.z,e.s);e.y=e.y===void 0?r:e.y+(r-e.y)*Math.min(1,t*10),e.r.object.position.set(n.x,e.y,n.z),e.r.object.rotation.y=Math.atan2(n.dx,n.dz),e.dir=n}let Z=performance.now(),Q=0;function $(e){let n=Math.min(.05,(e-Z)/1e3);Z=e;let s=n*(D&&!O?w:1);if(D&&!O){E+=s;let e=y.energy<=.02?B:C?z:R;y.v+=(e-y.v)*Math.min(1,s*1.5),y.energy=Math.max(0,Math.min(1,y.energy+(C&&y.energy>.02?-s/55:s/110))),y.s+=y.v*s;for(let e of b){let n=e.base*(1+.04*Math.sin(E/23+e.seed)+.02*Math.sin(E/7+e.seed*3));e.v+=(n-e.v)*Math.min(1,s*1.2),e.s+=e.v*s;let r=[y,...b].find(t=>t!==e&&t.s>e.s&&t.s-e.s<2.2&&Math.abs(t.lane-e.lane)<.8);r&&(e.lane+=(e.lane>r.lane?1:-1)*s*.8),e.lane=Math.max(.5,Math.min(t.halfWidth-.6,e.lane))}y.s>=c.total-1&&oe()}for(let e of[y,...b])e.s>c.total-1&&(e.s=c.total-1),ae(e,n),e.r.update(s,D&&!O?e.v:0);if(t.refines&&(Q+=n)>2){Q=0;for(let e of d){let t=c.at(e.s,e.lat);e.obj.position.y=l(t.x,t.z,e.s)}g.userData.replace(),v.userData.replace()}let f=[y,...b].sort((e,t)=>t.s-e.s);u.set(`d`,`${(Math.max(0,y.s)/1e3).toFixed(2)} / ${F} km`),P.length&&u.set(`leg`,[...P].reverse().find(([,e])=>y.s>=e)?.[0]||P[0][0]),u.set(`p`,`${J(y.v)} /km`),u.set(`t`,q(E)),u.set(`pos`,`${f.indexOf(y)+1} / ${f.length}`),u.energy(y.energy);let p=y.r.object.position,m=y.dir,h=k[T];h===`chase`?(K.set(p.x-m.dx*5.5,p.y+2.3,p.z-m.dz*5.5),Y.set(p.x+m.dx*6,p.y+1.2,p.z+m.dz*6)):h===`tv`?(K.set(p.x+m.dx*7+m.dz*3.2,p.y+1.9,p.z+m.dz*7-m.dx*3.2),Y.set(p.x,p.y+1.1,p.z)):h===`drone`?(K.set(p.x-m.dx*22,p.y+18,p.z-m.dz*22),Y.set(p.x+m.dx*10,p.y,p.z+m.dz*10)):(K.set(p.x+m.dx*.25,p.y+1.7,p.z+m.dz*.25),Y.set(p.x+m.dx*20,p.y+1.5,p.z+m.dz*20));let _=l(K.x,K.z,y.s)+.6;K.y<_&&(K.y=_),X||=(I.copy(K),U.copy(Y),!0);let x=h===`eyes`?1:Math.min(1,n*4);I.lerp(K,x),U.lerp(Y,Math.min(1,n*6)),a.position.copy(I),a.lookAt(U),o(p),t.onFrame?.(a),r.render(i,a),requestAnimationFrame($)}requestAnimationFrame($),window.__run={jump:e=>{y.s=e,b.forEach((t,n)=>t.s=e-3-n*1.5),y.y=void 0;for(let e of b)e.y=void 0;X=!1},total:c.total,at:c.at,aid:h,spots:()=>v.userData.spots};function oe(){O=!0;let e=[y,...b].sort((e,t)=>t.s-e.s);N.innerHTML=`<div class="box"><h2>Finished!</h2>
      <p>${((c.total-x)/1e3).toFixed(2)} km${x?` (from ${(x/1e3).toFixed(1)} km)`:``} in <b>${q(E)}</b> · average pace ${J((c.total-x)/E)} /km · place ${e.indexOf(y)+1} of ${e.length}</p>
      <button class="go">Run again</button></div>`,N.querySelector(`.go`).onclick=()=>location.reload()}}export{A as a,P as i,N as n,j as r,Y as t};