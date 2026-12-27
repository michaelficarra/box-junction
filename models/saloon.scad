// saloon.scad - four-door, three-box saloon, 2 x 1 tiles
include <car.scad>
PALETTE = ["#f2cb62","#fdf2cf","#8a6718","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
GH = [43.6, 61.6, 66, 42, 15, -74, -50, 41.4, 37.6];  CTAPER = .97;
BODY = [ // x, half width, underside, shoulder, top
  [-99.6,33,14,36,38.6], [-98.8,36.6,11.6,40.4,43], [-96,40,10,42.4,45.4], [-86,42.8,9,43.4,46.8], [-66,44,8,43.6,47],
  [-36,44,8,43.2,46.8], [0,43.8,8,42.6,46.4], [32,44,8,42,45.8], [52,44,8,40.8,44.2], [72,43.4,8.5,38.4,41.4],
  [87,41,9.5,35.2,37.8], [95,37.8,11,32,34.4], [98.6,33.6,12,28.6,31], [99.6,29,13.5,25.5,28] ];

BP = -13;                                                     // B-pillar centre
module side_glass() { pane(BP+1.3, 0, a=0); pane(0, BP-1.3, c=6.5); }
module b_pillars() translate([BP-2,WZ[0]]) square([4,WZ[1]-WZ[0]]);
module body_seams() {
  stroke([[33.4,60],[33.4,18],[32,16],[-34,16],[-37,19],[-44.6,33],[-46.4,40],[-46.4,60]]);     // both doors
  stroke([[BP,60],[BP,16]]);
  intersection() { seam(.4) bar(-63,40.6,6.6,5.4,1.4); }                                                 // fuel flap
}
module quarter_seams() { stroke([[80,14],[81,27],[85,32]],.32); stroke([[-75,12],[-76,26],[-83,36]],.32); }
module bonnet() polygon(loop2([[0,-36.5],[0,-36.5],[60,-36.5],[84,-32],[90,-14],[90,14],[84,32],[60,36.5],[0,36.5],[0,36.5]],5));
module boot() both_y() polygon([[-50,0],[-50,31],[-84,30.6],[-91,28.6],[-94.4,24.4],[-95.6,22.6],[-130,22.6],[-130,0]]);   // lid steps in to clear the lamps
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
  if (c=="light") hull() { translate([-40,0,65]) scale([3,.8,.6]) sphere(1.2,$fn=10); translate([-42.4,0,66.6]) scale([1.4,.6,1]) sphere(.5,$fn=8); }   // aerial
}
export_part();
