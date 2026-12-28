// cabrio.scad - open four-seat classic with the hood folded, 2 x 1 tiles
include <car.scad>
PALETTE = ["#d9a62e","#b5324a","#4a1826","#a9c4d6","#1a1e23","#dfe3e7","#fff8e2","#d8323c","#ff9322"];
R = 15.4; AX = [-57, 62]; RIM = "wire"; RR = 11; RIM_COL = "metal"; MIRROR_COL = "paint"; BOW = [7,4.6]; TAIL_X = -84;
BODY = [ // x, half width, underside, shoulder, top
  [-98.6,33.4,15,33,35.4], [-97.6,37.8,12,37.8,40.4], [-94,42.2,10,41,43.6], [-85,44,9,43,45.2], [-62,44,8.4,43.4,45.8],
  [-38,44,8,42,45], [-10,44,8,40.8,44.4], [18,44,8,40.6,44.4], [40,44,8,41,44.8], [62,44,8,40.6,43.8],
  [82,44,8.6,37.8,41], [91,43.2,10,35.4,38.4], [96.6,39.6,11.4,33.2,36], [98.6,33.6,13,30.6,33.2] ];
GH = [43, 60.6, 64, 39, 24, -60, -50, 37.8, 35.6];  CORN = [3.4,4];  CBOW = [5.4,5];  BW = 38.8;  FULL = undef;  ARCH = [0, .2, 0, 1.2];
// only the windscreen frame uses this: straight pillars that run on down into the body
CABIN = let(h=GH[1]-GH[0], e=GH[1]+1.2) concat([for (z=[GH[0]-9, GH[0]-5, GH[0]-2, GH[0]+2, GH[0]+h*.5, GH[1]-1.6, GH[1]-.2, e]) [z, scr(z), bak(z), wid(z), CORN[0], CORN[1], 0]],
  [[e+1.4, scr(e)-8, bak(e)+8, wid(e)-8, CORN[0], CORN[1], 0]]);
module shell(d=0) body(d);                                     // no roof: the skin is the body alone
module glazing() {}

module opening(o=0) offset(delta=o) polygon(loop2([[36.6,-12],[33.8,-30.4],[31.4,-36],[25,-36],[10,-35.2],[-26,-34.6],[-42,-32],[-46,-12],[-46,12],[-42,32],[-26,34.6],[10,35.2],[25,36],[31.4,36],[33.8,30.4],[36.6,12]],5));
module body_seams() { gap([[30.4,60],[30.4,17],[28.6,15],[-12,15],[-14.6,18],[-16,30],[-16,60]]); }
module fuel_door() translate([-64,38]) circle(2.9,$fn=28);
module bonnet() polygon(loop2([[0,-34],[0,-34],[56,-33.4],[80,-29],[88,-13],[88,13],[80,29],[56,33.4],[0,34],[0,34]],5));
module boot() both_y() polygon([[-64,0],[-64,28.6],[-65.4,30],[-76,29.6],[-83,27.4],[-88,25],[-91,24.4],[-130,24.4],[-130,0]]);
module boot_seam() plan(BOOT_Z,70) seam() boot();
module rear_seams() stroke([[-24.4,60],[-24.4,32],[-22.6,30],[22.6,30],[24.4,32],[24.4,60]]);
module headlamp() translate([26.4,29.4]) circle(5.2,$fn=32);
module taillamp() translate([31,33.6]) circle(4.7,$fn=28);                     // round lamps on the fixed rear corners
module reverse() translate([31,33.6]) circle(1.5,$fn=18);
module grille() translate([0,27.8]) polygon([for (a=[0:9:351]) [16*sign(cos(a))*pow(abs(cos(a)),.62), 6.2*sign(sin(a))*pow(abs(sin(a)),.62)]]);   // squared-off oval
module plate() bar(0,26,20,4.4);
module lowers() polygon([[-120,-5],[-120,14],[-70,13.4],[72,13.4],[120,14],[120,-5]]);

module screen_frame() on_cabin(.5,1.1) fore(GH[4]-6,90) difference() { screen_f(-1.1, 4); offset(delta=-1.7) screen_f(-1.1, 4); translate([-60,0]) square([120,41]); }
module minus(c) { if (c=="paint") difference() { plan(19.6,46.4) opening(); screen_frame(); } }      // the cut-out leaves the pillar feet whole

module pad(p,s,r=2.2) box(p,s,r);
module seat() {
  difference() {
    union() {
      hull() { pad([5,0,25],[22,18,6]); pad([8,0,26.4],[14,15,6]); }
      both() hull() { pad([5,8.6,26.4],[19,4,6.4],1.8); }
      hull() { pad([-6.6,0,28],[6,18,6]); pad([-11.6,0,45],[5,16,5]); }
      both() hull() { pad([-4.6,8.4,30],[6.4,4,5],1.8); pad([-9.6,8,42],[5.4,3.6,5],1.6); }
    }
    for (y=[-4.4,0,4.4]) translate([-3.2,y,37.4]) rotate([0,-16.4,0]) cube([2.2,.7,15],center=true);
    for (y=[-4.4,0,4.4]) translate([8,y,30]) cube([15,.7,1.6],center=true);
  }
  pad([-12.6,0,51.4],[4.6,10.4,5],1.5);
  both() rod([-12.4,2.6,46],[-12.6,2.6,50],.5,6);
}
module bench() difference() {
  union() { hull() { pad([-24,0,27],[16,54,7]); pad([-21,0,28],[10,52,7]); } hull() { pad([-33,0,31],[6,56,6]); pad([-39.4,0,43],[4.6,54,5]); } }
  for (y=[-20:5:20]) { translate([-33.4,y,38.4]) rotate([0,-27,0]) cube([2.4,.7,12],center=true); }
  translate([-24,0,31.5]) cube([24,.8,3],center=true);
}
// folded hood: a horseshoe wrapped tightly round the back of the cabin, in three pleats
module hood_plan(o=0) difference() {
  offset(delta=o) polygon(loop2([[-26,-36.4],[-27,-38],[-46,-38.4],[-57.4,-34.6],[-60.4,-14],[-60.4,14],[-57.4,34.6],[-46,38.4],[-27,38],[-26,36.4]],5));
  offset(delta=-o) opening(-.8); translate([-26.5-o,-60]) square([60,120]); }
// the stack is tallest at the back and slopes down to the doors: each layer is sheared in proportion to its height
HOOD = [43.2, .5, 10.4];                                         // base z, height at the front end, height at the back
module hood_layer(u, o) let(k=u*(HOOD[2]-HOOD[1])/34) multmatrix([[1,0,0,0],[0,1,0,0],[-k,0,1,HOOD[0]+u*HOOD[1]-k*26],[0,0,0,1]]) linear_extrude(.86) hood_plan(o);
module hood() { translate([0,0,41]) linear_extrude(2.6) hood_plan(-1);
  for (k=[0:2]) for (a=[-60:30:60]) hood_layer((k+(sin(a)+.866)/1.732)/3, -1.1*(1-cos(a))-k*.6); }
DRV = -17.4;                                                   // driver on the right

module extra(c) {
  frame = [GH[4]-6, 90];
  if (c=="paint") screen_frame();   // windscreen surround
  if (c=="light") { both() translate([-1,17.4,0]) seat(); bench(); }
  if (c=="dark") {
    intersection() { difference() { plan(19.6,60) opening(-.02); plan(20.6,61) opening(-1.5); } body(.4); }               // floor, door cards, coaming
    intersection() { hull() { box([25,0,41],[7,72,4],1.6); box([34,0,41.6],[12,74,4],1.4); box([31,0,34],[6,72,14],1.6); } plan(20,46) opening(-1); }      // dash
    hull() { box([21.6,DRV,42.4],[5,13,3],1.2); box([26,DRV,42],[5,15,4],1.2); }                                         // binnacle
    box([10,0,22],[34,7,4],1.2); box([18,0,25],[14,6,8],1.2);                                                     // console
    hood();
    on(-.3,.85) { bonnet_seam(); }
  }
  if (c=="metal") {
    on(1.3,.4) { fore(76,120) bar(0,18.5,96,3.2,1); fore(-120,-78) bar(0,19.4,96,3.2,1); }                             // bumpers
    on(.55,.6) fore(60,120) mir() difference() { headlamp(); offset(delta=-1) headlamp(); }
    on(.55,.6) fore(-120,-70) mir() difference() { offset(.8) taillamp(); offset(delta=-.3) taillamp(); }
    on(.5,.8) fore(60,120) difference() { offset(.4) grille(); offset(delta=-.9) grille(); }
    on(-.1,1.5) fore(60,120) intersection() { grille(); for (y=[-13:2.6:13]) translate([y-.45,10]) square([.9,30]); }
    on(.5,.5) side() { stroke([[-36.6,31.6],[42,31.6]],1.1); bar(-9,37.4,7.6,1.5,.6); }
    on(.45,.5) plan(30,70) translate([46,-.7]) square([38,1.4]);
    for (a=[90,210,330]) translate([15.4,DRV,40]) rotate([0,-62,0]) rotate(a) translate([3,0,0]) cube([6,1,.6],center=true);
    rod([8,0,22],[7,0,32],.5,8);
    for (y=[-3.2,3.2]) translate([19.4,DRV+y,42.2]) rotate([0,-90,0]) cylinder(r=2,h=.8,$fn=16,center=true);
    tailpipes(-93.6,24,10.8,1.9);
  }
  if (c=="glass") on_cabin(-.2,.35) fore(frame[0],frame[1]) difference() { offset(delta=-.7) screen_f(-.25); translate([-60,0]) square([120,41]); }
  if (c=="black") {
    translate([15.4,DRV,40]) rotate([0,-62,0]) { rotate_extrude($fn=32) translate([6.2,0]) circle(.75,$fn=8); cylinder(r=1.4,h=1.4,center=true,$fn=16); }
    rod([15.4,DRV,40],[24,DRV,35.6],.9,8);
    translate([7,0,32.6]) sphere(1.3,$fn=12);
  }
}
module wipers() {}
module brake3_zone() {}
module brake3_lamp() on(.3,1) fore(-120,-80) bar(0,37.4,14,1.7,.5);  // on the boot lid lip
export_part();
