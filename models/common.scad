// common.scad - shared helpers for the vehicle set
// ------------------------------------------------------------------
// Modelled at 100 units = 1 game tile, exported at 1/100, so a car is
// 2 x 1 and a truck 3 x 1. X = forward, Y = left, Z = up. The origin
// is the centre of the footprint, on the ground.
//
// Each vehicle file defines  shell(d)  (its outer skin, offset by d)
// and  colour(c)  (the geometry that belongs to one colour group).
// ------------------------------------------------------------------
part   = "all";     // "all" | paint | light | dark | glass | black | metal | lamp | tail | amber
detail = 2;         // curve steps per control segment (1 = low-poly, 3 = finer)
$fn    = 20;

GROUPS = ["paint","light","dark","glass","black","metal","lamp","tail","amber"];

module export_part() scale(0.01) {
  if (part == "all") for (g = GROUPS) color(PALETTE[search([g], GROUPS)[0]]) colour(g);
  else colour(part);
}

// ---------- curves ------------------------------------------------
function _b3(t) = [pow(1-t,3)/6, (3*pow(t,3)-6*t*t+4)/6, (-3*pow(t,3)+3*t*t+3*t+1)/6, pow(t,3)/6];
function _ci(R,i) = R[max(0, min(len(R)-1, i))];
function _row(R,i,t) = let(b=_b3(t)) b[0]*_ci(R,i-1) + b[1]*_ci(R,i) + b[2]*_ci(R,i+1) + b[3]*_ci(R,i+2);
// cubic B-spline through a table of rows; hits the first and last row exactly
function rows3(R, s=detail) = let(n=len(R)) concat(
  [R[0], _row(R,-1,0.62)],
  [for (i=[0:n-2]) for (k=[0:s-1]) _row(R,i,k/s)],
  [_row(R,n-1,0), _row(R,n-1,0.38), R[n-1]]);
// closed quadratic B-spline; doubling a control point makes a crease
function loop2(C, s=detail) = let(n=len(C)) [for (i=[0:n-1]) for (k=[0:s-1])
  let(t=k/s, a=C[i], b=C[(i+1)%n], c=C[(i+2)%n]) a*pow(1-t,2)/2 + b*(1+2*t-2*t*t)/2 + c*t*t/2];
function ramp(v) = let(u=max(0,min(1,v))) u*u*(3-2*u);

// ---------- skinning ----------------------------------------------
// rings: equal-length loops, counter-clockwise seen from the +axis end
module skin(rings) {
  n = len(rings[0]); m = len(rings);
  c0 = [for (k=[0:2]) let(v=[for (p=rings[0]) p[k]]) (max(v)+min(v))/2];
  c1 = [for (k=[0:2]) let(v=[for (p=rings[m-1]) p[k]]) (max(v)+min(v))/2];
  polyhedron(
    points = concat([for (r=rings) each r], [c0, c1]),
    faces  = concat(
      [for (i=[0:m-2]) for (j=[0:n-1]) let(a=i*n+j, b=i*n+(j+1)%n, c=a+n, d=b+n) each [[a,c,d],[a,d,b]]],
      [for (j=[0:n-1]) [m*n, j, (j+1)%n]],
      [for (j=[0:n-1]) [m*n+1, (m-1)*n+(j+1)%n, (m-1)*n+j]]),
    convexity = 10);
}

// Car body, lofted nose to tail.
// row = [x, half width, underside z, shoulder z, centreline top z]
// bow = how far the corners sweep back from the nose / tail in plan
// full = [belt z, half width at the belt, x where the door skin ends in front, and behind]: around those two places the
// shoulder takes the section of the door skin, then eases back to its own over the next 26 units, so no groove forms
function _full(x,F) = F==undef ? 0 : max(ramp((F[2]+34-x)/26)*ramp((x-F[2]+13)/9), F[3]==undef ? 0 : ramp((x-F[3]+30)/20)*ramp((F[3]+13-x)/9));
function _sec(r,d,F) = let(k=_full(r[0],F), w=r[1]+d, b=r[2]-d, s=r[3]+d, t=r[4]+d, h=s-b,
    half=[[w*.55,b],[w-3.4,b],[w-.35,b+1.4],[w-.2,b+h*.20],[w-.1,b+h*.42],[w,b+h*.75],each k==0 ? [[w-.7,s-2.2],[w-3.4,s-.1+(t-s)*.1],[w*.80,s+(t-s)*.60]] :
            let(z=min(F[0]+d,t-1), q=min(F[1]+d+.4,w-.1)) [[w-.7,s-2.2]*(1-k)+[w-.1,z-2.2]*k, [w-3.4,s-.1+(t-s)*.1]*(1-k)+[q,z]*k, [w*.80,s+(t-s)*.60]*(1-k)+[w*.865,min(z+1.4,t-.3)]*k],
          [w*.48,t-.15],[0,t+.25]])
    concat(half, [for (i=[len(half)-2:-1:0]) [-half[i][0], half[i][1]]], [[0,b]]);
module xloft(R, d=0, bow=[9,6], lean=[0,0], full=undef) {
  S  = rows3(R);
  x0 = R[0][0]; x1 = R[len(R)-1][0];
  function warp(x,y,z) = let(q=pow(y/44,2), f=ramp((x-45)/55), g=ramp((-x-45)/55),
       X = x - bow[0]*q*f + bow[1]*q*g - lean[0]*f*max(0,z-22)/20 + lean[1]*g*max(0,z-22)/20)
       [X + d*(X/100), y, z];
  function ring(r,k=1) = let(p=loop2(_sec(r,d,full),detail+1), zc=(r[2]+r[3])/2) [for (q=p) warp(r[0], q[0]*k, zc+(q[1]-zc)*k)];
  skin(concat([ring(R[0],.06), ring(R[0],.4), ring(R[0],.75)], [for (r=S) ring(r)], [ring(R[len(R)-1],.75), ring(R[len(R)-1],.4), ring(R[len(R)-1],.06)]));
}

// Greenhouse or truck cab, lofted upwards.
// row = [z, front x, rear x, half width, front corner r, rear corner r, crown]
function _plan(r,d,bf0,br0,tp,bulge,tight=false) = let(f=r[1]+d, a=r[2]-d, w=r[3]+d, v=w*(len(r)>7 ? r[7] : tp), k=min(1,(f-a)/36), p=r[4]*k, q=r[5]*k, bf=bf0*k, br=br0*k,
    m0=(f-bf-p+a+br+q)/2, mid=tight ? m0 : (f+a)/2, h=tight ? min(10*k,(f-bf-p-a-br-q)*.25) : 10*k,       // side points; tight keeps them in order on short roofs
    half=[[f-bf*.12,w*.36],[f-bf*.55,w-p-3],[f-bf,w],[f-bf-p,w],[mid+h,w+bulge],[mid-h,(w+v)/2+bulge],
          [a+br+q,v],[a+br,v],[a+br*.55,v-q-3],[a+br*.12,v*.36]])
    concat([[f,0]], half, [[a,0]], [for (i=[len(half)-1:-1:0]) [half[i][0], -half[i][1]]]);
// optional arch = [belt z, header z, peak x, header x front / rear, drop front / rear, crown, half width]:
// everything between belt and header is sheared down by _drop(), so the roof line curves and the glass follows it
function _drop(x, y, A) = let(u = x>A[2] ? (x-A[2])/(A[3]-A[2]) : (A[2]-x)/(A[2]-A[4]))
  (x>A[2] ? A[5] : A[6])*pow(min(1,u),2) + A[7]*pow(min(1,abs(y)/A[8]),2);
function _arch(p, A) = A==undef ? p : [p[0], p[1], p[2] - max(0,min(1,(p[2]-A[0])/(A[1]-A[0])))*_drop(p[0],p[1],A)];
module zloft(R, d=0, bf=7, br=4, taper=1, bulge=.6, s=detail, arch=undef) {
  S = rows3(R, s); n = len(R);
  function ring(r,k=1) = let(p=loop2(_plan(r,d,bf,br,taper,bulge,arch!=undef)), xm=(r[1]+r[2])/2, hl=(r[1]-r[2])/2+.01)
    [for (q=p) let(x=xm+(q[0]-xm)*k, y=q[1]*k) _arch([x, y, r[0] + (r==R[0] ? -d : d) - r[6]*(pow(y/r[3],2)*.7 + pow((x-xm)/hl,2)*.3)], arch)];
  skin(concat([for (r=S) ring(r)], [ring(R[n-1],.6), ring(R[n-1],.25)], arch==undef ? [] : [ring(R[n-1],.05)]));
}

// ---------- glazing --------------------------------------------------
// GH, CORN, CBOW, CTAPER are set per vehicle; pillars and glass all follow from them
CR = 86;  ROOF = 97;                       // truck cab: rear wall and roof height
GH = [44, 62, 66, 41, 14, -66, -42, 40.4, 33];  CORN = [3.4, 5];  CBOW = [8, 5];  CTAPER = .95;   // defaults
function g(i,j,z) = GH[i] + (GH[j]-GH[i])*(z-GH[0])/(GH[1]-GH[0]);   // straight-line pillars
function scr(z) = g(3,4,z);  function bak(z) = g(5,6,z);  function wid(z) = g(7,8,z);
GAP = 1.4;                                                        // beltline to glass
WZ  = [GH[0]+GAP, GH[1]-.4];                                      // glass bottom, top
function a_line(z) = scr(z)-CBOW[0]-CORN[0]/2-.7;                 // rear edge of the A-pillar
function c_line(z) = bak(z)+CBOW[1]+CORN[1]/2;                    // front edge of the rear corner
// side glass between two x edges; pass "a" / "c" offsets to follow the pillars
module pane(x0, x1, a=undef, c=undef) rnd(1) polygon([
  [a==undef ? x1 : a_line(WZ[0])-a, WZ[0]], [a==undef ? x1 : a_line(WZ[1])-a, WZ[1]],
  [c==undef ? x0 : c_line(WZ[1])+c, WZ[1]], [c==undef ? x0 : c_line(WZ[0])+c, WZ[0]]]);
module screen_f(m=.7) let(y0=wid(30)-(CORN[0]+3)/2-m, y1=wid(WZ[1])-(CORN[0]+3)/2-m) rnd(1) polygon([[-y0,30],[y0,30],[y1,WZ[1]],[-y1,WZ[1]]]);
module screen_b(m=2.4, z0=30) let(y0=wid(z0)*CTAPER-(CORN[1]+3)/2-m, y1=wid(WZ[1])*CTAPER-(CORN[1]+3)/2-m) rnd(1.4) polygon([[-y0,z0],[y0,z0],[y1,WZ[1]],[-y1,WZ[1]]]);

module on_cabin(h,d) intersection() { children(); difference() { cabin(h); cabin(-d); } }
module cut_cabin(d) difference() { children(); cabin(-d); }

// ---------- drawing 2D shapes onto the skin -------------------------
module side(y0=-300,y1=300) rotate([90,0,0]) translate([0,0,-y1]) linear_extrude(y1-y0) children(); // 2D is (x,z)
module fore(x0,x1) multmatrix([[0,0,1,x0],[1,0,0,0],[0,1,0,0],[0,0,0,1]]) linear_extrude(x1-x0) children(); // 2D is (y,z)
module plan(z0,z1) translate([0,0,z0]) linear_extrude(z1-z0) children();     // 2D is (x,y)
module rnd(r) offset(r) offset(delta=-r) children();
module seam(w=.7) difference() { offset(delta=w/2) children(); offset(delta=-w/2) children(); }
module stroke(P, w=.7) for (i=[0:len(P)-2]) hull() { translate(P[i]) circle(w/2,$fn=8); translate(P[i+1]) circle(w/2,$fn=8); }
DW = .34;  DD = .3;                                                            // door gaps: hairline width and depth
module gap(P) stroke(P, DW);
module mir() { children(); mirror([1,0]) children(); }                       // mirror a 2D shape left-right
module bar(x,y,w,h,r=-1) translate([x,y]) rnd(r<0 ? min(w,h)*.25 : r) square([w,h],center=true);
module both() { children(); mirror([0,1,0]) children(); }
module cut(d=.8)  difference() { children(); shell(-d); }                    // engrave to depth d
module on(h=.4, d=1.2) intersection() { children(); difference() { shell(h); shell(-d); } } // conformal applique
// box centred on p; r > 0 rounds every edge (built directly, no hull needed)
module box(p, s, r=0) translate(p) if (r==0) cube(s, center=true); else _rbox(s, r);
function _lvl(cx,cy,q,z) = [for (k=[0:3]) for (t=[0,30,60,90]) let(sx=(k==0||k==3)?1:-1, sy=k<2?1:-1) [sx*cx+q*cos(k*90+t), sy*cy+q*sin(k*90+t), z]];
module _rbox(s, r) let(cx=max(.05,s[0]/2-r), cy=max(.05,s[1]/2-r), cz=max(.05,s[2]/2-r))
  skin(concat([for (a=[78,45,18]) _lvl(cx,cy,r*cos(a),-cz-r*sin(a))], [for (a=[18,45,78]) _lvl(cx,cy,r*cos(a),cz+r*sin(a))]));
module rod(a, b, r, f=12) { v=b-a; L=norm(v);
  translate(a) rotate([0, acos(v[2]/L), atan2(v[1],v[0])]) cylinder(r=r, h=L, $fn=f); }
module path(P, r, f=10) { for (i=[0:len(P)-2]) rod(P[i], P[i+1], r, f); for (i=[1:len(P)-2]) translate(P[i]) sphere(r*1.02,$fn=f); }
module ycyl(r, y0, y1, f=40) rotate([90,0,0]) translate([0,0,-y1]) cylinder(r=r, h=y1-y0, $fn=f);

// ---------- wheels --------------------------------------------------
// axle along Y, outer face at y = 0, tyre spans y = -w..0
module _lathe(f) rotate([-90,0,0]) rotate_extrude($fn=f) children();
module tyre(R, rr, w, f=36) {
  _lathe(f) polygon([[rr,-1.2],[rr+.7,-.5],[R*.86,0],[R-1.0,-.9],[R,-2.4],[R,-w+2.4],[R-1,-w+.9],[R*.86,-w],[rr+.7,-w+.5],[rr,-w+1.2]]);
  ycyl(rr+.2, -w*.72, -w*.5, 24);                                // brake / dark backing
}
module _barrel(rr, w, f=36) _lathe(f) polygon([[rr+.35,-.9],[rr+.35,-1.6],[rr-.3,-w*.6],[rr-1.0,-w*.6],[rr-1.0,-1.8],[rr-.6,-.9]]);
module _hub(r, y, h) { ycyl(r, y-h, y, 16); }
module rim(style, rr, w) {
  _barrel(rr, w);
  if (style=="five") {
    for (i=[0:4]) rotate([0,i*72+18,0]) for (s=[-1,1]) hull() {
      translate([s*.9,-3.0,1.5]) cube([1.5,2.6,.5],center=true);
      translate([s*2.4,-2.2,rr-.8]) cube([1.7,1.8,.4],center=true); }
    _hub(2.9,-1.7,3); _hub(1.5,-1.2,1);
  }
  if (style=="ten") {
    for (i=[0:9]) rotate([0,i*36,0]) hull() {
      translate([0,-2.8,1.5]) cube([1.3,2.6,.5],center=true);
      translate([0,-2.0,rr-.8]) cube([1.5,1.8,.4],center=true); }
    _hub(2.9,-1.6,3); _hub(1.4,-1.1,1);
  }
  if (style=="blade") {
    for (i=[0:4]) rotate([0,i*72+18,0]) hull() {
      translate([0,-3.0,1.5]) cube([3.0,2.4,.5],center=true);
      translate([1.2,-1.9,rr-.8]) cube([5.0,1.4,.4],center=true); }
    _hub(3.0,-1.7,3); _hub(1.5,-1.2,1);
  }
  if (style=="wire") {
    for (i=[0:15]) rotate([0,i*22.5,0]) hull() {
      translate([(i%2-.5)*1.6,-1.6,1.6]) cube([.55,.8,.4],center=true);
      translate([(i%2-.5)*-1.4,-3.0,rr-.8]) cube([.55,.8,.4],center=true); }
    _hub(2.6,-1.3,3); _hub(1.3,-.5,1.2);
  }
  if (style=="steel") difference() {
    union() { ycyl(rr-.6,-4.2,-2.8,40); _hub(4.2,-1.8,2); _hub(2.2,-1.1,1); }
    for (i=[0:7]) rotate([0,i*45,0]) translate([0,0,rr*.68]) ycyl(1.25,-9,9,12);
  }
}
