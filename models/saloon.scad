// saloon.scad - four-door, three-box saloon, 2 x 1 tiles
include <car.scad>
PALETTE = ["#f2cb62","#fdf2cf","#8a6718","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
GH = [43.6, 66, 69, 42, 19.6, -71.4, -55, 42.6, 37.8];  CTAPER = .97;  CBOW = [7,1.6];  ARCH = [-8, 1.5, 2.2, 1.6];
BODY = [ // x, half width, underside, shoulder, top
  [-99.6,34.5,14,36,38.6], [-98.8,38.6,11.6,40.4,43], [-96,42.4,10,42.4,45.4], [-87,44,9,43.4,46.8], [-66,44,8,43.6,47],
  [-36,44,8,43.2,46.8], [0,44,8,42.6,46.4], [32,44,8,42,45.8], [52,44,8,40.8,44.2], [72,44,8.5,38.4,41.4],
  [88,44,9.5,35.2,37.8], [95,42.6,11,32.4,34.8], [98.6,38.8,12,29.4,31.8], [99.6,33.8,13.5,26.6,29] ];

BP = -13;                                                     // B-pillar centre
module side_glass() { win([[BP+1.3,B0],[a_x(B0,1.4),B0],[a_x(99,1.4),99],[BP+1.3,99]]);
  win([[BP-1.3,B0],[BP-1.3,99],[c_x(99,6),99],[c_x(B0+4,6),B0+4],[c_x(B0+4,6)+3.4,B0]]); }              // kicks forward at the foot of the rear pillar
module b_pillars() translate([BP-2,B0]) square([4,WZ[1]-B0]);
module body_seams() {
  gap(concat([a_seam()[1], a_seam()[0]], [[33,40],[33,18],[31.6,16],[-34,16],[-37,19],[-41.6,29],[-47,35.4],[-54.6,40],[-61,43.4]], c_seam(4.2)));     // both doors; the rear one arcs over the wheel
  gap([[BP,roofline(BP)],[BP,16]]); gap(door_top(c_seam(4.2)[1][0], a_seam()[1][0]));
}
module backlight() screen_b(3.4, foot=5);                          // narrower at the foot, so it stays hidden behind the rear pillars from the front
module roof_zone() {}                                           // body-colour roof
module fuel_door() bar(-72.4,39.4,6.6,5.4,1.4);
module bonnet() polygon(loop2([[0,-36.5],[0,-36.5],[60,-36.5],[84,-32],[90,-14],[90,14],[84,32],[60,36.5],[0,36.5],[0,36.5]],5));
module boot() both_y() polygon([[-50,0],[-50,31],[-74,30.4],[-82,28.4],[-87.6,24.8],[-91,23],[-94,22.6],[-130,22.6],[-130,0]]);   // lid steps in to clear the lamps
module rear_seams() stroke([[-22.6,60],[-22.6,26],[-20.6,23.8],[20.6,23.8],[22.6,26],[22.6,60]]);
module handles() for (x=[-4,-37.5]) bar(x,39.2,7.6,1.6,.6);
module headlamp() rnd(1.2) polygon([[20.5,29.6],[21.5,32.6],[33,35.4],[41,37.4],[42,34.4],[36.5,30.6],[27,28.6]]);
module taillamp() rnd(1) polygon([[23.8,32],[23.8,39.8],[36,40.4],[50,40.6],[50,35.4],[41,32.4],[32,31.4]]);
module reverse() rnd(.6) polygon([[24.8,33],[24.8,35.4],[33.4,35.2],[33,32.8]]);
module grille()   rnd(1.4) polygon([[-16.5,22.4],[-18.5,29.6],[18.5,29.6],[16.5,22.4]]);
module slats()    for (z=[24.2,26,27.8]) bar(0,z,34,.6,.1);
module intake()   { rnd(1) polygon([[-24,14.8],[-22,18.6],[22,18.6],[24,14.8]]); mir() rnd(1) polygon([[28,15],[27,19.2],[37,20.6],[37,16]]); }

module extra(c) {
  if (c=="metal") { on(.38) fore(80,120) translate([0,26]) circle(2.1,$fn=20); tailpipes(-95.4,27,11.6); }
  if (c=="paint") hull() { translate([-44,0,67.6]) scale([3.4,.9,.8]) sphere(1.2,$fn=10); translate([-47,0,70.6]) scale([1.4,.6,1]) sphere(.6,$fn=8); }   // aerial
}
export_part();
