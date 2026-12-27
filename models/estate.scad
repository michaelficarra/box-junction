// estate.scad - five-door estate with roof rails and roof box, 2 x 1 tiles
include <car.scad>
PALETTE = ["#e58a78","#fbe6df","#7c2417","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
R = 15.8; AX = [-56, 63]; RIM = "ten"; RR = 11.2; FLARE = .9; FLARE_COL = "dark"; TAIL_X = -88; BOW = [9,3.4];
BODY = [
  [-99.6,35,15,36,40], [-98.8,38,12.5,42,45], [-96.5,40.4,11,44.4,47], [-86,43,10,44.8,48], [-66,44,9,44.8,48],
  [-36,44,9,44.6,48], [0,43.8,9,44.2,47.8], [32,44,9,43.6,47.4], [52,44,9,42.4,45.8], [72,43.4,9.5,39.8,42.8],
  [87,41,10.5,37,39.6], [95,39,12,35,37.4], [98.6,36,13,32.8,35], [99.6,32.4,14.5,30.4,32.8] ];
GH = [45.4, 64.4, 69, 42, 15, -98, -88, 41.4, 38.4];  CTAPER = .97;  CORN = [3.4,4.5];  CBOW = [8,4];
BP = -13; CP = -49;                                            // B and C pillars
module side_glass() { pane(BP+1.3, 0, a=0); pane(CP+1.3, BP-1.3); pane(0, CP-1.3, c=3); }
module b_pillars() for (x=[BP,CP]) translate([x-2,WZ[0]]) square([4,WZ[1]-WZ[0]]);
module backlight() screen_b(6, GH[0]+2.6);
module body_seams() {
  stroke([[33.4,60],[33.4,19],[32,17],[-34,17],[-38,21],[-45.6,34],[-49,42],[-49,60]]); stroke([[BP,60],[BP,17]]);
  intersection() { seam(.4) bar(-65,42.4,6.6,5.4,1.4); } }
module quarter_seams() { stroke([[80,15],[81,28],[85,33.4]],.32); stroke([[-78,14],[-79,27],[-88,34]],.32); }
REAR_X = -80;
module rear_seams() stroke([[-29.6,64],[-31.6,47],[-31.6,27],[-28.8,22.8],[28.8,22.8],[31.6,27],[31.6,47],[29.6,64]]);   // tailgate
module bonnet() polygon(loop2([[0,-36.5],[0,-36.5],[60,-36.5],[84,-32],[90,-14],[90,14],[84,32],[60,36.5],[0,36.5],[0,36.5]],5));
module handles() for (x=[-4,-40.5]) bar(x,41,7.6,1.6,.6);
module headlamp() bar(26.2,29.2,16,7.4,1.2);                       // twin square lamps, facing forward
module lens() for (y=[22.5,29.9]) bar(y,29.2,6.3,5.8,.9);
module taillamp() rnd(1) polygon([[32.8,30.4],[32.8,46.6],[31.8,56],[33.4,57.6],[50,56],[50,30.4]]);     // beside the tailgate, up the rear pillars
module reverse() bar(37,37,14,2.6,.5);
module tail_clip() side() polygon([[-130,20],[-93.6,20],[-93,45],[-86.4,58],[-86.4,70],[-130,70]]);
module grille()   rnd(1.6) polygon([[-14.4,22.4],[-16.4,32.4],[16.4,32.4],[14.4,22.4]]);
module slats()    { for (z=[24.9,27.4,29.9]) bar(0,z,35,.7,.1); }
module intake()   { rnd(1) polygon([[-24,15.6],[-22.6,18.8],[22.6,18.8],[24,15.6]]); mir() rnd(1) polygon([[27.6,16],[27,21],[36.4,22.4],[37,17]]); }
module plate() bar(0,29.6,21,4.8);
module lowers() polygon([[-120,-5],[-120,21],[-82,20],[-72,15.4],[72,15.4],[84,18],[120,18],[120,-5]]);

module brake3_zone() {}                                       // the third brake light sits in the spoiler edge
module brake3_lamp() box([-90.6,0,65.8],[1.2,13,1.1],.35);
module extra(c) {
  if (c=="dark") {
    both() { path([[5,31.6,67.4],[0,31.8,71.2],[-72,31.8,71.2],[-77,31.6,67.4]], 1.1, 8); for (x=[-24,-48]) box([x,31.8,69.6],[4,1.6,3.6]); }
    for (x=[-10,-60]) box([x,0,72.6],[3.6,65,1.5],.6);
    hull() both() { translate([-82,27.4,66.6]) sphere(1,$fn=10); translate([-88.6,26.8,65.8]) sphere(.8,$fn=10); translate([-90,12,65.8]) sphere(.8,$fn=10); }   // small tailgate lip
  }
  if (c=="paint") roofbox();
  if (c=="metal") { on(.38) fore(80,120) translate([0,27.4]) circle(2.2,$fn=20); tailpipes(-94.8,28,13); }
}
// ski box: long and broad with a pointed nose; runs most of the roof
module roofbox() difference() {
  hull() both() { translate([-76,17.4,75]) sphere(1.8,$fn=14); translate([4,14.6,75]) sphere(1.8,$fn=14); translate([15,5.6,75.2]) sphere(1.8,$fn=14);
                  translate([-73.6,16,80.6]) sphere(2.8,$fn=14); translate([-12,15.2,80.8]) sphere(2.8,$fn=14); translate([3,6.4,78.6]) sphere(2.4,$fn=14); }
  difference() { box([-30,0,77.2],[120,60,.5]); hull() both() { translate([-76.6,17.2,77.2]) cube(1.6,center=true); translate([4,14.4,77.2]) cube(1.6,center=true); translate([14.6,5.4,77.2]) cube(1.6,center=true); } }
}
export_part();
