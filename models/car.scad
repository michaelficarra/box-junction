// car.scad - the pipeline every 2 x 1 car runs through.
// A car file includes this, then overrides the tables and shapes below
// (OpenSCAD keeps the last definition of a name).
include <common.scad>

R = 15;  AX = [-55, 63];  TW = 11;  RR = 10.6;  RIM = "five";     // wheels: radius, axle x, width, rim
TRACK = 43.4;                                                     // outer tyre face
FLARE = 0;  FLARE_COL = "paint";                                  // arch lip
RIM_COL = "light";  MIRROR_COL = "dark";
TAIL_X = -91;                                                     // tail lamps wrap forward to here
BOW = [9,5];  LEAN = [0,0];

// ---- greenhouse: everything glazed is derived from this one table ----
// [belt z, header z, roof z, windscreen x at belt, at header, rear glass x at belt, at header,
//  half width at belt, at header]
GH   = [44, 62, 66, 41, 14, -66, -42, 40.4, 33];
CORN = [3.4, 5];          // corner radius: windscreen, rear
CBOW = [8, 5];            // how far the windscreen / rear glass bow in plan
CTAPER = .95;             // roof narrows towards the tail
CABIN = let(zb=GH[0], h=GH[1]-GH[0], e=GH[1]+1.2, H=GH[2]-e, F=scr(e), B=bak(e), W=wid(e), L=F-B) concat(
  [[zb-9, scr(zb)-1, bak(zb)+1, wid(zb)-3, CORN[0], CORN[1], 0]],
  [for (z=[zb-4, zb-1, zb+h*.35, zb+h*.7, GH[1]-1.6, GH[1]-.2, e]) [z, scr(z), bak(z), wid(z), CORN[0], CORN[1], 0]],
  [[e+H*.60, F-L*.055, B+L*.055, W-2.6, CORN[0], CORN[1], 0], [e+H*.90, F-L*.19, B+L*.19, W-9, CORN[0], CORN[1], .1],
   [e+H*1.06, F-L*.32, B+L*.32, W-17, CORN[0], CORN[1], .35]]);

module body(d=0)  xloft(BODY, d, bow=BOW, lean=LEAN);
module cabin(d=0) zloft(CABIN, d, bf=CBOW[0], br=CBOW[1], taper=CTAPER);
module shell(d=0) { body(d); cabin(d); }

// ---- shapes in side view (x,z), front/rear view (y,z) or plan (x,y) ----
module side_glass() {}   module b_pillars() {}   module body_seams() {}   module rear_seams() {}
module quarter_seams() {}                                         // bumper-to-quarter-panel gaps: hairlines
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
module roof2d() translate([-200,GH[1]+1]) square([400,60]);
module extra(c) {}       module minus(c) {}

module brake3() bar(0, WZ[1]-1.7, 15, 1.9, .5);                      // high-level brake light, top of the rear glass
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
        cut_cabin(1.4) { glazing(); intersection() { cabin(.1); side() b_pillars(); } }
        cut(.9) { difference() { side() body_seams(); cabin(.3); } bonnet_seam(); boot_seam(); fore(-120,REAR_X) rear_seams(); }
        cut(.22) side() quarter_seams();
        cut(1.7) fore(60,120) { mir() headlamp(); grille(); intake(); }
        cut(1.5) rearward() taillamp();
        cut(1.1) fore(-120,-88) plate();
        cut(.6) side() roof2d();
      }
      if (c=="light") { on(0,.6) side() roof2d(); }
      if (c=="dark") {
        difference() { on(.4,12) side() lowers(); cut(1.7) fore(60,120) intake(); }
        on(.8,.6) side() handles();
      }
      if (c=="glass") { difference() { on_cabin(-.4,1.4) glazing(); side() b_pillars(); brake3_zone(); } car_mirrors("glass"); }
      if (c=="black") {
        car_wheels("tyre");
        box([0,0,14],[180,51,11],2);
        for (x=AX) translate([x,0,R]) ycyl(2,-36,36,10);
        on_cabin(-.3,1.4) side() b_pillars();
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
// door mirrors sit at the foot of the A-pillar and reach the full 1-tile width
MIRROR = [a_line(GH[0])-3, GH[0]+4.4];
module car_mirrors(k) both() translate([MIRROR[0],0,MIRROR[1]]) {
  if (k=="dark") {
    hull() { translate([.6,43.6,0]) scale([1,1,1.1]) sphere(1.9,$fn=12); translate([.2,47.94,.5]) scale([.95,.75,1.15]) sphere(2.75,$fn=14);
             translate([-1.2,43.8,.2]) scale([.4,1,1.1]) sphere(2.1,$fn=12); translate([-1.4,47.9,.6]) scale([.4,.8,1.1]) sphere(2.5,$fn=12); }
    hull() { translate([1.4,39.4,-3]) sphere(1.1,$fn=8); translate([.6,43.4,-.8]) sphere(1.1,$fn=8); }
  }
  if (k=="glass") hull() { translate([-2.3,44,.3]) scale([.2,1,1]) sphere(1.5,$fn=12); translate([-2.6,47.7,.6]) scale([.2,.8,1]) sphere(1.9,$fn=12); }
}
// wipers parked along the foot of the screen, following the bonnet line
WIPERS = [[-30,-5],[-1,25]];                                      // blade spans, y
module wipers() intersection() {
  difference() { cabin(.5); cabin(-.6); }
  union() for (w=WIPERS) {
    intersection() { difference() { body(2.5); body(1.7); } fore(GH[4],80) translate([w[0],20]) square([w[1]-w[0],50]); }
    intersection() { body(2.1); fore(GH[4],80) stroke([[w[1]-1.4,GH[0]-9],[w[1]-7,GH[0]+7]],1.1); }
  }
}
