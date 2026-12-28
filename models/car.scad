// car.scad - the pipeline every 2 x 1 car runs through.
// A car file includes this, then overrides the tables and shapes below
// (OpenSCAD keeps the last definition of a name).
include <common.scad>

R = 15;  AX = [-55, 63];  TW = 11;  RR = 10.6;  RIM = "five";     // wheels: radius, axle x, width, rim
TRACK = 43.6;                                                     // outer tyre face, flush with the side panels
FLOOR = 8;                                                        // underside of the sills
FLARE = 0;  FLARE_COL = "paint";                                  // arch lip
RIM_COL = "light";  MIRROR_COL = "dark";
TAIL_X = -91;                                                     // tail lamps wrap forward to here
BOW = [6,3.6];  LEAN = [0,0];

// ---- greenhouse: everything glazed is derived from this one table ----
// [belt z, header z, roof z, windscreen x at belt, at header, rear glass x at belt, at header,
//  half width at belt, at header]
GH   = [44, 62, 66, 41, 14, -66, -42, 40.4, 33];
CORN = [3.4, 5];          // corner radius: windscreen, rear
CBOW = [8, 5];            // how far the windscreen / rear glass bow in plan
CTAPER = .95;             // roof narrows towards the tail
ARCH = [-10, 1.8, 2.4, 1.3];   // roof line: x of the highest point, fall to the windscreen, fall to the rear, fall to the sides
ARCHV = [GH[0], GH[1], ARCH[0], GH[4], GH[6], ARCH[1], ARCH[2], ARCH[3], GH[8]];
SKF = GH[3];  SKT = .996;   // front end of the door skins, and how much they close in towards the back
SKX = -72;  SKB = 0;  SKQ = CORN[1];  // tuck-under at the foot, rear end and corner radius of that skin
FOOT = [[GH[5]+5,9],[GH[5]+2.5,8]];   // and of the two rows just below the belt
BW = 44;  LO = 13;         // body half width and foot of the door skins: doors and window frames are one surface, sill to roof
CABIN = let(zb=GH[0], h=GH[1]-GH[0], e=GH[1]+1.2, H=GH[2]-e, F=scr(e), B=bak(e), W=wid(e), L=F-B) concat(
  [for (q=[[LO-4,BW-4,SKB],[LO-2.8,BW-1.2,SKB*.35],[LO-1.2,BW+.06,0],[LO+3,BW+.1,0],[zb-6,BW+.1,0]]) [q[0], SKF, max(bak(zb),SKX)+q[2], q[1], CORN[0], SKQ, 0, SKT]],      // door skins, a hair proud of the body
  [[zb-3.4, scr(zb), FOOT[0][0], BW-.35, CORN[0], FOOT[0][1], 0, 1], [zb-1.5, scr(zb), FOOT[1][0], (BW+wid(zb))/2+.3, CORN[0], FOOT[1][1], 0, 1]],
  [for (z=[zb, zb+h*.35, zb+h*.7, GH[1]-1.6, GH[1]-.2, e]) [z, scr(z), bak(z), wid(z), CORN[0], CORN[1], 0, 1+(CTAPER-1)*min(1,.4+(z-zb)/h)]],
  [[e+H*.55, F-L*.035, B+L*.04, W-2.2, CORN[0], CORN[1], 0, CTAPER], [e+H*.84, F-L*.12, B+L*.13, W-7.6, CORN[0], CORN[1], .04, CTAPER],
   [e+H*1.12, F-L*.26, B+L*.27, W-16, CORN[0], CORN[1], .1, CTAPER]]);

REAR_END = max(GH[5],SKX) < -92 ? undef : max(GH[5],SKX)+CBOW[1]+CORN[1];      // where the skin stops behind the doors (undef: it runs to the tail)
FULL = [GH[0], GH[7], GH[3]-CBOW[0]-CORN[0], REAR_END];
module body(d=0)  xloft(BODY, d, bow=BOW, lean=LEAN, full=FULL);
module cabin(d=0) zloft(CABIN, d, bf=CBOW[0], br=CBOW[1], taper=CTAPER, bulge=0, arch=ARCHV);
module shell(d=0) { body(d); cabin(d); }

// ---- shapes in side view (x,z), front/rear view (y,z) or plan (x,y) ----
// ---- windows: drawn in side view, trimmed by the roof curve, edges parallel to the pillars
function ztop(x) = WZ[1] - _drop(x, GH[8], ARCHV);
module under_roof() polygon(concat([[-120,0],[120,0]], [for (x=[120:-3:-120]) [x, ztop(x)]]));
module win(P, r=1.5) rnd(r) intersection() { polygon(P); under_roof(); }
function a_x(z, a=0) = GH[3]-CBOW[0]-CORN[0]/2-.7-a + (GH[4]-GH[3])*(z-GH[0])/(GH[1]-ARCH[1]-ARCH[3]-GH[0]);   // A-pillar edge
function c_x(z, c=0) = GH[5]+CBOW[1]+CORN[1]/2+c + (GH[6]-GH[5])*(z-GH[0])/(GH[1]-ARCH[2]-ARCH[3]-GH[0]);     // rearmost pillar edge
// door shut lines run up beside the glass and end on the roof line
function roofline(x) = ztop(x)+.8;                                 // just under the edge of the roof panel
function door_top(x0,x1) = [for (k=[0:.1:1]) let(x=x0+k*(x1-x0)) [x, roofline(x)]];
function a_seam() = let(x=a_x(GH[1]-ARCH[1]-ARCH[3]+1.2,-.5)) [[a_x(GH[0],-.5),GH[0]], [x, roofline(x)]];         // up the A-pillar
function c_seam(c) = let(x=c_x(GH[1]-ARCH[2]-ARCH[3]+1.2,c)) [[c_x(GH[0]+3,c),GH[0]+3], [x, roofline(x)]];       // up the rear pillar
B0 = GH[0]+.5;                                                       // bottom of the side glass
SZ = GH[0]-6;                                                     // screens are drawn from just below the belt line
module _screen(y0, y1, z0, drop, r) rnd(r) polygon(concat([[-y0,z0],[y0,z0]], [for (k=[1:-.125:-1]) [k*y1, WZ[1]-drop-ARCH[3]*pow(k*y1/GH[8],2)]]));
module screen_f(m=.7, r=1.5) _screen(wid(SZ)-(CORN[0]+3)/2-m, wid(WZ[1])-(CORN[0]+3)/2-m, SZ, ARCH[1], r);
module screen_b(m=2.4, z0=GH[0]-6, foot=0) _screen(wid(z0)*CTAPER-(CORN[1]+3)/2-m-foot, wid(WZ[1])*CTAPER-(CORN[1]+3)/2-m, z0, ARCH[2], 1.8);
module side_glass() {}   module b_pillars() {}   module body_seams() {}   module rear_seams() {}
module fuel_door() {}                                             // one per car, on the right-hand side only
module bonnet() {}       module boot() {}        module handles() {}
module headlamp() {}     module lens() offset(delta=-.75) headlamp();   // housing and the lit part inside it
module taillamp() {}    module reverse() {}   module grille() {}       module slats() {}      module intake() {}
// tail lamps: housing on the fixed rear corners, red lens, optional reversing light. They face
// rearwards and only turn the corner as far as tail_clip() allows; boot and tailgate lines stop short.
module tail_lens() difference() { offset(delta=-.6) taillamp(); offset(.35) reverse(); }
module tail_clip() translate([-130,-60,0]) cube([130+TAIL_X,120,100]);
module rearward() intersection() { fore(-120,-60) mir() children(); tail_clip(); }
module backlight() screen_b();
module plate() bar(0,28,21,4.6);
module lowers() polygon([[-120,-5],[-120,17],[-80,15.5],[-70,13],[74,13],[84,15.5],[120,17],[120,-5]]);
module pillars() intersection() { b_pillars(); under_roof(); }
// roof panel in the second colour: everything above a line that runs parallel to the glass all the way round
module roof_zone() skin([for (x=[-120:4:120]) concat([for (y=[-60:4:60]) [x, y, GH[1]+1.3-_drop(x,y,ARCHV)]], [[x,60,130],[x,-60,130]])]);
module extra(c) {}       module minus(c) {}

module brake3() bar(0, WZ[1]-ARCH[2]-1.7, 15, 1.9, .5);                      // high-level brake light, top of the rear glass
module brake3_zone() fore(-120, GH[6]+12) brake3();
module brake3_lamp() on_cabin(.15,1) brake3_zone();
module glazing() intersection() { cabin(.1); union() { side() side_glass(); fore(GH[4]-12,90) screen_f(); fore(-120,GH[6]+12) backlight(); } }
// panels whose edge follows the glass: the cabin itself, grown by e, trims them
module follow(e) intersection() { children(); cabin(e); }
module bonnet_seam() difference() { plan(24,70) seam() bonnet(); cabin(.3); }          // bonnet runs right up to the glass
REAR_X = -95.6;                                                   // rear_seams() are cut only behind here
BOOT_Z = 38;                                                      // boot line runs over the deck to here, then down the tail as rear_seams()
module boot_seam() difference() { plan(BOOT_Z,70) seam() boot(); cabin(.3); }

module arches(r) for (x=AX) translate([x,R]) circle(r,$fn=44);
WELL_IN = 26;                                                      // how far in the wheel wells reach
module wells() both() side(WELL_IN,70) arches(R+1.6);
module flare() if (FLARE>0) on(FLARE,1) side() difference() { arches(R+4.4); arches(R+1.6); translate([-200,-40]) square([400,50]); }

module colour(c) {
  difference() {
    union() {
      if (c=="paint") difference() {
        shell();
        side() lowers();
        cut_cabin(1.4) { glazing(); intersection() { cabin(.1); side() pillars(); } }
        cut(DD) side() body_seams();
        cut(.9) { bonnet_seam(); boot_seam(); fore(-120,REAR_X) rear_seams(); }
        cut(DD) side(-60,0) seam(DW) fuel_door();
        cut(1.7) fore(60,120) { mir() headlamp(); grille(); intake(); }
        cut(1.5) rearward() taillamp();
        cut(1.1) fore(-120,-88) plate();
        cut(.6) roof_zone();
      }
      if (c=="light") { on(0,.6) roof_zone(); }
      if (c=="dark") {
        difference() { on(.4,12) side() lowers(); cut(1.7) fore(60,120) intake(); }
        on(.8,.6) side() handles();
      }
      if (c=="glass") { difference() { on_cabin(-.4,1.4) glazing(); side() pillars(); brake3_zone(); } car_mirrors("glass"); }
      if (c=="black") {
        car_wheels("tyre");
        box([0,0,FLOOR+6],[156,51,10],2);
        for (x=AX) translate([x,0,R]) ycyl(2,-36,36,10);
        on_cabin(-.3,1.4) side() pillars();
        on(-.8,1.7) fore(60,120) { grille(); intake(); mir() headlamp(); }
        on(-.7,1.5) rearward() taillamp();
        on(-.1,1.6) fore(60,120) slats();
        wipers();
      }
      if (c=="lamp")  { on(.25,1.6) fore(60,120) mir() lens(); on(.25,1.4) rearward() reverse(); }
      if (c=="tail")  { on(.25,1.4) rearward() tail_lens(); brake3_lamp(); }
      if (c=="metal") on(.05,1.1) fore(-120,-88) plate();
      if (c==FLARE_COL) flare();
      if (c==RIM_COL) car_wheels("rim");
      if (c==MIRROR_COL) car_mirrors("dark");
      extra(c);
    }
    if (c=="paint" || c=="dark") wells();
    minus(c);
  }
}

module both_y() { children(); mirror([0,1]) children(); }
module tailpipes(x,y,z,r=2.2) both() translate([x,y,z]) rotate([0,90,0]) difference() { scale([.8,1,1]) cylinder(r=r,h=6,center=true,$fn=16); translate([0,0,-3]) scale([.8,1,1]) cylinder(r=r-.6,h=4,center=true,$fn=16); }
module car_wheels(k) for (x=AX) both() translate([x,TRACK,R]) if (k=="tyre") tyre(R,RR,TW); else rim(RIM,RR,TW);
// door mirrors stand on the door skin, wholly behind the door gap, and reach the full 1-tile width
MZ = 1.6;                                                         // height of the mirror above the belt line
MIRROR = [a_x(GH[0]+MZ+3.7,-.5)-3.2, GH[0]+MZ];
module car_mirrors(k) both() translate([MIRROR[0],0,MIRROR[1]]) {
  if (k=="dark") {
    hull() { translate([.6,43.6,0]) scale([1,1,1.1]) sphere(1.9,$fn=20); translate([.2,47.94,.5]) scale([.95,.75,1.15]) sphere(2.75,$fn=22);
             translate([-1.2,43.8,.2]) scale([.4,1,1.1]) sphere(2.1,$fn=20); translate([-1.4,47.9,.6]) scale([.4,.8,1.1]) sphere(2.5,$fn=20); }
    hull() { translate([0,40.5,-4.8]) sphere(1.3,$fn=14); translate([.2,44.6,-.8]) sphere(1.1,$fn=14); }
  }
  if (k=="glass") hull() { translate([-2.3,44,.3]) scale([.2,1,1]) sphere(1.5,$fn=20); translate([-2.6,47.7,.6]) scale([.2,.8,1]) sphere(1.9,$fn=20); }
}
// wipers parked along the foot of the screen, following the bonnet line
WIPERS = [[-30,-5],[-1,25]];                                      // blade spans, y
module wipers() intersection() {
  difference() { cabin(.35); cabin(-.6); }
  difference() { body(1.5); body(.8); }
  union() for (w=WIPERS) fore(GH[4],80) translate([w[0],20]) square([w[1]-w[0],50]);
}
