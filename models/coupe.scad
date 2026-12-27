// coupe.scad - low fastback coupe with stripes and a wing, 2 x 1 tiles
include <car.scad>
PALETTE = ["#7fd987","#e6fbe2","#1d5a28","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
R = 16.2; AX = [-60, 61]; RIM = "blade"; RR = 12; TW = 12.5; TRACK = 44; FLARE = 0; TAIL_X = -86; BOW = [12,7];
BODY = [
  [-99.6,30,17,37,39.4], [-98.8,35.4,14,40.6,42.6], [-95.6,40,11,42.6,44.6], [-84,43.6,8.6,43.4,45.4], [-64,45.2,7,43,45],
  [-42,44,6.6,41.4,44], [-14,42.4,6.4,39.4,42.6], [16,42.4,6.4,38.8,41.8], [38,43.8,6.4,39.4,40.6], [61,44.6,6.6,38.4,38.6],
  [80,43,7,34.6,34.6], [92,39.8,8,29.6,30.2], [97.6,35.6,9,25.2,26.4], [99.6,30,10.5,21.4,23.2] ];
GH = [41, 55.8, 59.8, 27, -4, -88, -51, 39.8, 35.4];  CORN = [3.2,5];  CBOW = [10,7];  CTAPER = .94;
BP = -29;
module side_glass() { pane(BP+1.2, 0, a=0); rnd(.8) polygon([[BP-1.4,WZ[0]],[BP-1.4,WZ[1]],[BP-8,WZ[1]],[BP-27,WZ[0]+1.6],[BP-27.6,WZ[0]]]); }
module b_pillars() translate([BP-2,WZ[0]]) square([4,WZ[1]-WZ[0]]);
module backlight() screen_b(8, 49.4);                              // compact rear screen, high on the tail
module body_seams() { stroke([[18.4,60],[18.4,17],[16,13.6],[-25,13.6],[-28,17],[-31.4,30],[-31.4,60]]); }
module quarter_seams() { stroke([[80,12],[81.6,24],[86.4,29]],.32); stroke([[-78,12],[-79,27],[-86,35.6]],.32); }
module bonnet() polygon(loop2([[0,-34],[0,-34],[56,-33],[80,-28],[91,-13],[91,13],[80,28],[56,33],[0,34],[0,34]],5));
module brake3() bar(0, WZ[1]-.9, 12, .8, .3);
module handles() bar(-23,36.6,7.4,1.5,.6);
module roof2d() {}
// pop-up headlamps, shown raised: a body-colour pod hinged at the back, black face, one wide lens
module pod(d=0) translate([0,27,0]) hull() {
  for (y=[-6.4,6.4]) { translate([68.6,y*.94,35.2]) sphere(1.1+d,$fn=12); translate([82.6,y,43]) sphere(1.3+d,$fn=12); translate([84.6,y,30]) sphere(1.3+d,$fn=12); translate([70,y,30]) sphere(1+d,$fn=8); } }
module pod_face(m) translate([0,27,0]) multmatrix([[0,-.154,1,89.1],[1,0,0,0],[0,1,0,0],[0,0,0,1]]) linear_extrude(8,center=true) translate([0,37.4]) rnd(1.2) square([13.4-2*m,9.6-2*m],center=true);
module taillamp() rnd(1.6) polygon([[21.6,29],[21.6,38],[38.6,38.4],[40.6,36],[40,31.4],[36,29]]);          // black panel with two round lamps
module tail_lens() for (y=[26.4,34.8]) translate([y,33.6]) difference() { circle(3.7,$fn=28); circle(1.6,$fn=18); }
module reverse() for (y=[26.4,34.8]) translate([y,33.6]) circle(1.3,$fn=18);
module boot() both_y() polygon([[-60,0],[-60,31],[-84,30],[-91.6,26],[-94.4,21.6],[-95.4,20.4],[-130,20.4],[-130,0]]);
module rear_seams() stroke([[-20.4,60],[-20.4,33.4],[-18.4,31.6],[18.4,31.6],[20.4,33.4],[20.4,60]]);
module grille()   rnd(1.4) polygon([[-21,12],[-17,20],[17,20],[21,12]]);
module slats()    for (z=[14.6,17.2]) bar(0,z,38,.6,.1);
module intake()   mir() rnd(1.2) polygon([[26,12],[25,18.4],[38,23],[40,13.4]]);
module plate() bar(0,27.6,21,4.8);
module lowers() polygon([[-120,-5],[-120,20],[-82,18],[-72,11.6],[72,11.6],[84,11.4],[120,11.4],[120,-5]]);
module stripes() difference() {
  plan(25,100) both_y() translate([-110,3.2]) square([230,8.4]);
  glazing(); fore(-120,-80) offset(.6) plate(); follow(-.2) plan(20,45) square(300,center=true);
}
module vents() both() plan(20,60) for (i=[0:4]) hull() { translate([52.4+i*2.9,35]) circle(.5,$fn=8); translate([51.4+i*2.9,39.6]) circle(.5,$fn=8); }   // small louvres on top of the front wings, over the wheels

module minus(c) if (c=="paint") { cut(.6) stripes(); cut(1.3) vents(); cut(1.2) fore(-120,-88) diffuser(); cut(.9) both() plan(26,60) translate([76.6,27]) seam(.6) rnd(1.4) square([19.4,16.6],center=true); }
module diffuser() rnd(1) polygon([[-29,8],[-25,19],[25,19],[29,8]]);
module extra(c) {
  if (c=="paint") both() difference() { pod(); intersection() { pod_face(0); difference() { pod(1); pod(-.8); } } }
  if (c=="light") difference() { on(0,.6) stripes(); cut(.9) { bonnet_seam(); boot_seam(); fore(-120,REAR_X) rear_seams(); } }
  if (c=="lamp") both() intersection() { pod_face(1.1); difference() { pod(.1); pod(-1); } }
  if (c=="black") { both() intersection() { pod_face(0); difference() { pod(-.4); pod(-1.2); } } on(-.6,1.3) vents(); on(.45,2) fore(-120,-88) diffuser(); }
  if (c=="dark") {
    // wing: aerofoil blade, end plates, posts
    rotate([90,0,0]) linear_extrude(79,center=true) translate([-91,54.6]) rotate(-7) rnd(.4) polygon([[7.4,0],[5,1.7],[0,1.9],[-7.6,.5],[-7.6,0],[0,-.2]]);
    both() { translate([-91.4,39.6,54.8]) rotate([90,0,0]) linear_extrude(1.2,center=true) rnd(1) polygon([[-8,-3.4],[6.4,-2.6],[8,.6],[6,3.4],[-8,4]]);
             hull() { box([-89,23,54.4],[6,1.6,1]); box([-85.6,23,42.6],[9,1.8,1]); } }
    intersection() { hull() { translate([0,0,6]) linear_extrude(1.4) projection() difference() { body(1.4); translate([-300,-100,-1]) cube([370,200,200]); } } translate([72,-60,0]) cube([27.9,120,20]); } // splitter
    both() rotate([90,0,0]) translate([0,0,-44.8]) linear_extrude(2.4) polygon([[40,6.4],[40,9.4],[-38,11.4],[-40,6.4]]); // sill blades
    for (y=[-16,-5.4,5.4,16]) hull() { box([-92,y,8.4],[8,.9,1]); box([-97.6,y,13],[2.4,.9,10]); }
  }
  if (c=="metal") { on(.38) plan(20,60) translate([94.4,0]) circle(2.3,$fn=24);       // badge on top of the nose, between the stripe ends
    tailpipes(-96.4,9.8,14.6,2.5); }
}
export_part();
