// pickup.scad - single-cab pickup with a load bed and crates, 2 x 1 tiles
include <car.scad>
PALETTE = ["#8fd0ea","#e4f6fc","#1f5f79","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
R = 17; AX = [-57, 62]; RIM = "steel"; RR = 11; TW = 12; FLARE = 1.1; FLARE_COL = "dark"; TAIL_X = -93.4; BOW = [5,1.6];
BODY = [ // x, half width, underside, shoulder, top
  [-99.6,38.4,18,48,49.4], [-99,41.4,16,49.6,50.6], [-97,43.2,14.4,50.2,51], [-86,44,14,50.4,51.2], [-66,44,13,50.4,51.2],
  [-36,44,13,50.2,51.4], [0,44,13,49.6,52.4], [32,44,13,49,52], [52,44,13,48.2,51], [72,44,13.6,46.8,49.4],
  [88,44,14.6,44.6,47], [95,43,16,43,45.4], [98.6,39.8,17,41,43.4], [99.6,36.2,19,39,41.4] ];
GH = [50.4, 73.6, 76.8, 45, 27, -13.9, -13.9, 43.7, 41.8];  CORN = [3.4,2];  CBOW = [6.4,0];  CTAPER = 1;  ARCH = [8, 1, .8, 1.4];  FLOOR = 13;  REAR_END = undef;      // slab sides, upright rear screen
// roof: the rear corners round off as it rises, in plan and in profile
CABIN = let(zb=GH[0], h=GH[1]-GH[0], e=GH[1]+.6, H=GH[2]-e, F=scr(e), B=bak(e), W=wid(e)) concat(
  [for (q=[[14.4,40],[15.6,42.8],[17,44.06],[21,44.1],[zb-6,44.1],[zb-2,44]]) [q[0], scr(zb), bak(zb), q[1], 3.4, .6, 0]],       // door skins and cab sides are one surface, sill to window
  [for (z=[zb, zb+h*.35, zb+h*.7]) [z, scr(z), bak(z), wid(z), 3.4, .8+2.4*max(0,(z-zb)/h), 0]],
  [[GH[1]-1.2, scr(GH[1]-1.2), B, W, 3.4, 4.2, 0], [e, F, B+.3, W-.2, 3.6, 5.4, 0], [e+H*.5, F-1.3, B+1.4, W-1.8, 4, 7, 0],
   [e+H*.86, F-4.6, B+4.6, W-6.6, 4, 8, .06], [e+H*1.04, F-10.4, B+10.4, W-15, 4, 8, .14]]);
module side_glass() win([[-7.6,B0],[a_x(B0,1.4),B0],[a_x(99,1.4),99],[-7.6,99]]);
module backlight() screen_b(3.4, GH[0]+3);
module body_seams() { gap(concat([a_seam()[1], a_seam()[0]], [[36.7,46],[36.7,24],[34.5,20.6],[-7.4,20.6],[-9.8,24],[-9.8,roofline(-9.8)]])); gap(door_top(-9.8, a_seam()[1][0])); }
module roof_zone() {}                                           // body-colour roof
module fuel_door() bar(-27,42.6,7,5.6,1.4);
module brake3() bar(0,GH[1]+.6,17,1.9,.5);                     // above the rear window
module bonnet() polygon(loop2([[0,-37],[0,-37],[66,-37.4],[88,-35],[94,-15],[94,15],[88,35],[66,37.4],[0,37],[0,37]],5));
module handles() bar(-3.4,44.6,8,2,.6);
LAMP = [30,34.8];                                              // halo lamps: a lit ring round a projector
module headlamp() translate(LAMP) circle(6.7,$fn=40);
module lens() translate(LAMP) { difference() { circle(6.3,$fn=40); circle(4.5,$fn=36); } circle(2.6,$fn=24); }
GATE = 30.2;                                                   // tailgate half width = inside of the bed
module tailgate() translate([-GATE,28.6]) square([2*GATE,40]);
module taillamp() rnd(1) translate([GATE+.7,29]) square([20,17]);    // on the fixed bed corners, beside the tailgate
module reverse() bar(40,34.6,17.6,3,.5);
module grille()   rnd(1.6) polygon([[-21.8,29.6],[-21.8,41],[21.8,41],[21.8,29.6]]);
module slats()    { for (z=[32.4,35.3,38.2]) bar(0,z,42.6,1,.2); }
module intake()   { rnd(1) polygon([[-22,20.6],[-21,24.8],[21,24.8],[22,20.6]]); mir() translate([31.6,23]) circle(2.6,$fn=18); }
module plate() bar(0,21.6,19,4.4);
module lowers() polygon([[-120,-5],[-120,26],[-84,26],[-72,17.6],[72,17.6],[86,28],[120,28],[120,-5]]);

BED = [-94.6,-16.4];                                           // load bed, inner x range
WELL_IN = 31.2;                                                // wells stop short of the bed, so its walls stay flat
module bed(d=0) translate([BED[0]-d,-GATE-d,25.6-d]) cube([BED[1]-BED[0]+2*d,2*GATE+2*d,60]);
module minus(c) if (c=="paint") {
  bed(1);
  translate([-15.2,-60,14]) cube([1.3,120,33.6]);              // gap between cab and bed
  translate([-16.2,-60,47]) cube([2.3,120,20]);                 // the cab's rear wall is one flat plane, sill to roof
  translate([-120,-60,48.9]) cube([105,120,20]);
  fore(-101,-97.6) { seam(.7) tailgate(); bar(0,40,13,5,1.2); }   // tailgate shut line and handle recess
}
else if (c=="dark") { both() translate([-101,GATE-.35,40]) cube([6.6,.7,20]); cut(.3) fore(-120,-88) plate(); }   // split the rail cap at the tailgate, recess the plate
module extra(c) {
  if (c=="dark") {
    difference() { bed(1); bed(0); translate([-120,-60,48.9]) cube([105,120,60]); for (y=[-25.2:6:25]) translate([BED[0]+1,y,25]) cube([76,2.4,1.4]); } // bed liner
    difference() { translate([-26.4,0,0]) translate([-70.8,0,48.9]) plan_rail(); translate([BED[0],-30.2,40]) cube([BED[1]-BED[0],60.4,40]); }
    on(.4,.8) fore(-120,-96) bar(0,41.4,9,1.6,.4);
  }
  if (c=="dark") translate([-16.4,-41,20]) cube([4,82,27.4]);                                          // closes the gap behind the cab
  if (c=="light") { crate([-76,13,26.2],[27,29,21],0); crate([-74,-15.8,26.2],[24,24,15],8); crate([-37,-8,26.2],[25,35,17],-3); }
  if (c=="metal") on(.3,.4) fore(-120,-88) plate();                                                   // plate sits on the bumper
  if (c=="metal") on(.38) fore(80,120) translate([0,35.3]) circle(2.6,$fn=20);
}
module plan_rail() linear_extrude(1.5) translate([40.2,0]) rnd(2) square([82.6,72.4],center=true);
module crate(p,s,a) translate([p[0],p[1],p[2]+s[2]/2]) rotate(a) difference() {
  cube(s,center=true);
  for (m=[0,1]) mirror([0,m,0]) { translate([0,s[1]/2,0]) for (z=[-1,1]) translate([0,0,z*s[2]/6]) cube([s[0]-4.4,1.2,.8],center=true); 
    translate([0,s[1]/2,0]) difference() { cube([s[0]-4.4,1,s[2]-4.4],center=true); cube([s[0]-4.9,.9,s[2]-4.9],center=true);} }
  for (m=[0,1]) mirror([m,0,0]) { translate([s[0]/2,0,0]) for (z=[-1,1]) translate([0,0,z*s[2]/6]) cube([1.2,s[1]-4.4,.8],center=true);
    translate([s[0]/2,0,0]) difference() { cube([1,s[1]-4.4,s[2]-4.4],center=true); cube([.9,s[1]-4.9,s[2]-4.9],center=true);} }
  for (k=[-1.5:1:1.5]) translate([k*s[0]/4.6,0,s[2]/2]) cube([.8,s[1]-4.4,1.2],center=true);
}
export_part();
