// coupe.scad - low fastback coupe with stripes and a wing, 2 x 1 tiles
include <car.scad>
PALETTE = ["#7fd987","#e6fbe2","#1d5a28","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
R = 16.2; AX = [-60, 61]; RIM = "blade"; RR = 12; TW = 12.5; TRACK = 44.1; FLARE = 0; TAIL_X = -93; BOW = [8,4.6];
BODY = [ // x, half width, underside, shoulder, top
  [-99.6,34,17,37,39.4], [-98.8,38.8,14,40.6,42.6], [-95.6,42.8,11,42.6,44.6], [-86,44.6,8.6,43.4,45.4], [-64,44.6,7,41.6,44.6],
  [-42,44.4,6.6,39,43], [-14,44,6.4,38.6,42.4], [16,44,6.4,38.8,41.8], [38,44.3,6.4,39.4,40.6], [61,44.5,6.6,38.4,38.6],
  [76.6,44.6,7,34.6,34.9], [87,44,8,30,31], [91.6,40.4,9,25.6,27.2], [93.6,34.4,10.5,21.8,24] ];
GH = [41, 59, 61.8, 27, .6, -90, -65, 41, 35.6];  CORN = [3.2,5];  CBOW = [10,7];  CTAPER = .94;  BW = 44.2;  LO = 12;  SKF = 35;  MZ = .6;  ARCH = [-20, 1.3, 2.2, 1.7];
BP = -36.8;
module side_glass() { win([[BP+1.2,B0],[a_x(B0,1.4),B0],[a_x(99,1.4),99],[BP+1.2,99]]);
  win([[BP-1.4,B0],[BP-1.4,99],[BP-15.4,99],[BP-15.4,56],[BP-21.4,52],[BP-31,45.4],[BP-28.6,B0+.6],[BP-24.6,B0]]); }   // quarter light sweeps up with the tail
module b_pillars() translate([BP-2,B0]) square([4,WZ[1]-B0]);
module backlight() screen_b(8, 47.6);                              // compact rear screen, high on the tail
module body_seams() { gap(concat([a_seam()[1], a_seam()[0]], [[16.4,38.8],[20,36.4],[21.6,32.6],[21.6,17],[19.2,13.6],[-30.6,13.6],[-33.6,17],[BP,29],[BP,roofline(BP)]]));
  gap(door_top(BP, a_seam()[1][0])); }
module fuel_door() translate([-62,38.6]) circle(2.9,$fn=28);
module bonnet() polygon(loop2([[0,-34],[0,-34],[56,-33],[76.6,-28],[85.6,-13],[85.6,13],[76.6,28],[56,33],[0,34],[0,34]],5));
module brake3() bar(0, WZ[1]-ARCH[2]-.4, 12, .8, .2);
module handles() bar(-28.4,36.6,7.4,1.5,.6);
module roof_zone() {}
// pop-up headlamps, shown raised: a body-colour pod hinged at the back, black face, one wide lens
module pod(d=0) translate([0,27,0]) hull() {
  for (y=[-5.1,5.1]) { translate([70.6,y*.94,35]) sphere(1+d,$fn=12); translate([82.9,y,41]) sphere(1.2+d,$fn=12); translate([84.6,y,30]) sphere(1.3+d,$fn=12); translate([71.6,y,30]) sphere(1+d,$fn=8); } }
module pod_face(m) translate([0,27,0]) multmatrix([[0,-.154,1,89.1],[1,0,0,0],[0,1,0,0],[0,0,0,1]]) linear_extrude(8,center=true) translate([0,36.5]) rnd(1.1) square([10.6-2*m,7.4-2*m],center=true);
module taillamp() rnd(1.6) polygon([[21.4,24.2],[21.4,32.6],[34.8,32.6],[36.6,31],[36.6,26],[34.8,24.2]]);          // black panel with two round lamps, on the rear face only
module tail_lens() for (y=[25.4,32.2]) translate([y,28.4]) difference() { circle(2.9,$fn=28); circle(1.2,$fn=18); }
module reverse() for (y=[25.4,32.2]) translate([y,28.4]) circle(1.05,$fn=18);
module boot() both_y() polygon([[-60,0],[-60,31],[-76,29.8],[-84,26],[-88.6,22],[-92,20.4],[-130,20.4],[-130,0]]);
module rear_seams() stroke([[-20.4,60],[-20.4,33.4],[-18.4,31.6],[18.4,31.6],[20.4,33.4],[20.4,60]]);
module grille()   rnd(1.4) polygon([[-21,12],[-17,20],[17,20],[21,12]]);
module slats()    for (z=[14.6,17.2]) bar(0,z,38,.6,.1);
module intake()   mir() rnd(1.2) polygon([[26,12],[25,18.4],[38,23],[40,13.4]]);
module plate() bar(0,27.6,21,4.8);
module lowers() polygon([[-120,-5],[-120,20],[-82,18],[-72,11.6],[72,11.6],[84,11.4],[120,11.4],[120,-5]]);
module stripes() difference() {
  plan(25,100) both_y() translate([-110,3.2]) square([230,8.4]);
  glazing(); fore(-120,-88) translate([-60,0]) square([120,31.6]); follow(-.2) plan(20,45) square(300,center=true);
}
module vents() both() plan(20,60) for (i=[0:4]) hull() { translate([57+i*2.9,35.4]) circle(.5,$fn=8); translate([56+i*2.9,40]) circle(.5,$fn=8); }   // small louvres on top of the front wings, over the wheels

module minus(c) if (c=="paint") { cut(.6) stripes(); cut(1.3) vents(); cut(1.2) fore(-120,-88) diffuser(); cut(.9) both() plan(26,60) translate([77.4,27]) seam(.6) rnd(1.4) square([17.4,13.8],center=true); }
module diffuser() rnd(1) polygon([[-29,8],[-25,19],[25,19],[29,8]]);
module nose_plan() projection() intersection() { body(.6); translate([66,-60,0]) cube([60,120,60]); }
module splitter() intersection() { hull() { nose_plan(); translate([5.8,0]) nose_plan(); } translate([72,-60]) square([27.95,120]); }
module extra(c) {
  if (c=="paint") both() difference() { pod(); intersection() { pod_face(0); difference() { pod(1); pod(-.8); } } }
  if (c=="light") difference() { on(0,.6) stripes(); cut(.9) { bonnet_seam(); boot_seam(); fore(-120,REAR_X) rear_seams(); } }
  if (c=="lamp") both() intersection() { pod_face(1.1); difference() { pod(.1); pod(-1); } }
  if (c=="black") { both() intersection() { pod_face(0); difference() { pod(-.4); pod(-1.2); } } on(-.6,1.3) vents(); on(.45,2) fore(-120,-88) diffuser(); }
  if (c=="dark") {
    // wing: aerofoil blade, end plates, posts
    rotate([90,0,0]) linear_extrude(79,center=true) translate([-91,51.4]) rotate(-7) rnd(.4) polygon([[7.4,0],[5,1.7],[0,1.9],[-7.6,.5],[-7.6,0],[0,-.2]]);
    both() { translate([-91.4,39.6,51.6]) rotate([90,0,0]) linear_extrude(1.2,center=true) rnd(1) polygon([[-8,-3.4],[6.4,-2.6],[8,.6],[6,3.4],[-8,4]]);
             hull() { box([-89,14.6,51.2],[6,1.8,1]); box([-86.4,14.6,42.6],[9,2,1]); } }             // posts stand on the boot lid, inside its gaps
    translate([0,0,5.4]) linear_extrude(1.9) splitter();     // splitter: a flat lip well ahead of the nose, seen from above
    both() rotate([90,0,0]) translate([0,0,-44.8]) linear_extrude(2.4) polygon([[40,6.4],[40,9.4],[-38,11.4],[-40,6.4]]); // sill blades
    for (y=[-16,-5.4,5.4,16]) hull() { box([-92,y,8.4],[8,.9,1]); box([-97.6,y,13],[2.4,.9,10]); }
  }
  if (c=="metal") { on(.38) plan(20,60) translate([88.8,0]) circle(2.3,$fn=24);       // badge on top of the nose, between the stripe ends
    tailpipes(-96.4,9.8,14.6,2.5); }
}
export_part();
