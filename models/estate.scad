// estate.scad - five-door estate with roof rails and roof box, 2 x 1 tiles
include <car.scad>
PALETTE = ["#e58a78","#fbe6df","#7c2417","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
R = 15.8; AX = [-56, 63]; RIM = "ten"; RR = 11.2; FLARE = .9; FLARE_COL = "dark"; TAIL_X = -88; BOW = [6,3];
BODY = [ // x, half width, underside, shoulder, top
  [-94,30,15,36,40], [-93.2,35,13.5,41,44], [-90.6,40.4,12.4,43.6,46.4], [-83,43.4,10.4,44.8,48], [-66,44,9,44.8,48],
  [-36,44,9,44.6,48], [0,44,9,44.2,47.8], [32,44,9,43.6,47.4], [52,44,9,42.4,45.8], [72,44,9.5,39.8,42.8],
  [88,44,10.5,37,39.6], [95,42.6,12,35,37.4], [98.6,38.8,13,32.8,35], [99.6,34.6,14.5,30.4,32.8] ];
GH = [45.4, 68, 71, 42, 19.6, -98, -89, 42.6, 38.4];  CTAPER = .97;  CORN = [3.4,4.5];  CBOW = [7,4];  LO = 14;  SKT = 1;  SKX = -100.3;  SKB = 3.4;  SKQ = 6;  FOOT = [[-99.9,6],[-99.2,5.4]];  ARCH = [-14, 1.5, 1.9, 1.6];
BP = -13; CP = -49;                                            // B and C pillars
module side_glass() { win([[BP+1.3,B0],[a_x(B0,1.4),B0],[a_x(99,1.4),99],[BP+1.3,99]]); win([[CP+1.3,B0],[BP-1.3,B0],[BP-1.3,99],[CP+1.3,99]]);
  win([[CP-1.3,B0],[CP-1.3,99],[c_x(99,3),99],[c_x(B0,3),B0]], 2.4); }
module b_pillars() for (x=[BP,CP]) translate([x-2,B0]) square([4,WZ[1]-B0]);
module backlight() screen_b(6, GH[0]+2.6);
module body_seams() {
  gap(concat([a_seam()[1], a_seam()[0]], [[33,41],[33,19],[31.6,17],[-34,17],[-38,21],[-45.6,34],[CP,42],[CP,roofline(CP)]])); gap([[BP,roofline(BP)],[BP,17]]); gap(door_top(CP, a_seam()[1][0])); }
module fuel_door() bar(-65,42.4,6.6,5.4,1.4);
REAR_X = -80;
module rear_seams() stroke([[-29.6,64],[-31.6,47],[-31.6,27],[-28.8,22.8],[28.8,22.8],[31.6,27],[31.6,47],[29.6,64]]);   // tailgate
module bonnet() polygon(loop2([[0,-36.5],[0,-36.5],[60,-36.5],[84,-32],[90,-14],[90,14],[84,32],[60,36.5],[0,36.5],[0,36.5]],5));
module handles() for (x=[-4,-40.5]) bar(x,41,7.6,1.6,.6);
module headlamp() bar(26.2,29.2,16,7.4,1.2);                       // twin square lamps, facing forward
module lens() for (y=[22.5,29.9]) bar(y,29.2,6.3,5.8,.9);
module taillamp() rnd(1) polygon([[32.8,30.4],[32.8,46.6],[31.8,56],[33.4,57.6],[50,56],[50,30.4]]);     // beside the tailgate, up the rear pillars
module reverse() intersection() { bar(37,37,14,2.6,.5); offset(delta=-.6) taillamp(); }
module tail_clip() side() polygon([[-130,20],[-93.6,20],[-93,45],[-86.4,58],[-86.4,70],[-130,70]]);
module grille()   rnd(1.6) polygon([[-14.4,22.4],[-16.4,32.4],[16.4,32.4],[14.4,22.4]]);
module slats()    { for (z=[24.9,27.4,29.9]) bar(0,z,35,.7,.1); }
module intake()   { rnd(1) polygon([[-24,15.6],[-22.6,18.8],[22.6,18.8],[24,15.6]]); mir() rnd(1) polygon([[27.6,16],[27,21],[36.4,22.4],[37,17]]); }
module plate() bar(0,29.6,21,4.8);
module lowers() polygon([[-120,-5],[-120,21],[-82,20],[-72,15.4],[72,15.4],[84,18],[120,18],[120,-5]]);

module brake3_zone() {}                                       // the third brake light sits under the lip spoiler
module brake3_lamp() box([-90.9,0,66.1],[2,16,1.7],.45);
module extra(c) {
  if (c=="dark") {
    both() path(concat([[13,31.4,66.8]], [for (x=[3:-11:-63]) [x,31.8,rail(x)]], [[-74,31.4,67.6]]), 1.2, 8);              // rails sweep down into the roof at both ends
    both() for (x=[-29]) box([x,31.8,rail(x)-1.6],[5,1.6,3.2]);
    for (x=BARS) { box([x,0,74.2],[4.4,65,1.6],.75); both() box([x,31.8,72.8],[5.4,3.6,3.8],.7); }                           // bars clamped to the rails
    lip(); box_base();
  }
  if (c=="paint") roofbox();
  if (c=="metal") { on(.38) fore(80,120) translate([0,27.4]) circle(2.2,$fn=20); tailpipes(-93,28,10); }
}
function rail(x) = 71.6 - _drop(x,0,ARCHV);                    // roof rails follow the roof line
BARS = [-12, -45];                                             // front bar by the pillar between the doors
// ski box, after the usual 215 x 90 cm size: domed lid, lip at the join, shallower base. It sits towards the front
// so the tailgate can open. row = [x, half width, lid height]
BOX = rows3([[-68,15,4],[-67.4,17.6,7],[-65,19.6,9.6],[-58,20.6,11.2],[-44,21,12.2],[-28,21,12.4],[-12,20.6,11.6],[1,19.4,9.6],[11,17.2,6.8],[18,13.8,4.2],[22,9,2],[23,4.6,.8]], 3);
JOIN = 79.6;
module box_plan(o=0) offset(delta=o) polygon(concat([for (r=BOX) [r[0],r[1]]], [for (i=[len(BOX)-1:-1:0]) [BOX[i][0],-BOX[i][1]]]));
module roofbox() {
  skin([for (r=BOX) concat([for (a=[0:15:180]) [r[0], r[1]*sign(cos(a))*pow(abs(cos(a)),.62), JOIN+.8+r[2]*pow(abs(sin(a)),.66)]], [[r[0],-r[1],JOIN],[r[0],r[1],JOIN]])]);
  translate([0,0,JOIN-.8]) linear_extrude(1.7) box_plan(.9);
}
module box_base() hull() { translate([0,0,JOIN-1.2]) linear_extrude(.6) box_plan(-.5); translate([-1,0,74.8]) linear_extrude(.6) box_plan(-5); }
// lip spoiler: grows out of the back of the roof and kicks up; the third brake light is on its underside
module lip() hull() { both() { translate([-85,27,67]) sphere(.8,$fn=10); translate([-85,13,67.8]) sphere(.8,$fn=10); translate([-89.2,26.6,65.5]) sphere(.7,$fn=10); translate([-89.8,12,66.3]) sphere(.7,$fn=10);
    translate([-91.8,26.2,67.4]) sphere(.55,$fn=10); translate([-92.8,12,68.6]) sphere(.55,$fn=10); }
  translate([-85,0,68.1]) sphere(.8,$fn=10); }
export_part();
