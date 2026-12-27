// tanker.scad - three-axle fuel tanker, 3 x 1 tiles
include <truck.scad>
PALETTE = ["#9a98ea","#e9e9fb","#2f2a86","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];

X0 = -147;  X1 = 77;  CZ = 70;  RY = 43;  RZ = 33;                             // tank ends, axis height, half axes
// flattened oval section with shallow dished ends
DISH = [[.5,0],[.78,1.2],[.9,2.4],[.965,4],[.992,6],[1,9]];                   // [scale, distance in from the end]
module tank(d=0) { function pw(v) = sign(v)*pow(abs(v), .8);
  function ring(x,k) = [for (a=[0:7.5:352.5]) [x, (RY+d)*k*pw(cos(a)), CZ+(RZ+d)*k*pw(sin(a))]];
  skin(concat([for (p=DISH) ring(X0-d+p[1],p[0])], [for (i=[len(DISH)-1:-1:0]) ring(X1+d-DISH[i][1],DISH[i][0])])); }
TOP = CZ+RZ;
module slab(x,w) translate([x-w/2,-60,20]) cube([w,120,120]);
module coaming() difference() {                                                  // raised trough round the hatches
  hull() { box([-36,0,TOP-5],[200,37,2]); box([-38,0,TOP+6],[186,33,2]); }
  hull() { box([-36,0,TOP-1.2],[190,31,.4]); box([-38,0,TOP+8],[181,29,1]); } }
module extra(c) {
  if (c=="paint") {
    difference() { tank(); for (x=[-66,4]) difference() { slab(x,.7); tank(-.7); } }                                         // compartment welds
    coaming();
  }
  if (c=="light") {
    for (x=[-136,-63.4,6.6,66]) difference() { intersection() { slab(x,3.2); difference() { tank(.7); tank(-1); } } translate([-200,-17,TOP-6]) cube([400,34,20]); }
    on_tank(.5) side() bar(-28,CZ-1,48,14,1.5);                                                                               // blank sign panel
    translate([X0-.4,-24,CZ-15]) rotate([0,0,0]) box([0,0,0],[1.2,22,12],.4);                                                  // rear plate
  }
  if (c=="dark") {
    for (x=[-100,-36,28]) translate([x,0,TOP-1.6]) { cylinder(r=9,h=4,$fn=28); cylinder(r=7,h=6,$fn=28); rotate(20) translate([0,0,6.2]) cube([15,2,1.2],center=true); translate([10,0,3]) cube([3,5,5],center=true); }
    for (x=[-138,-100,-52,-4,44]) intersection() { translate([x,-34,30]) cube([6,68,24]); difference() { translate([-200,-60,0]) cube([400,120,80]); tank(-.5); } }      // cradles
    both() path([[-148.6,8,30],[-148.6,8,92],[-143,8,TOP+4],[-130,8,TOP+7]],.8,6);                                            // ladder
    for (z=[37:7:93]) rod([-148.6,-8,z],[-148.6,8,z],.6,6);
    both() translate([-147,20,28]) cube([232,18,2.4]);                                                                         // hose decks
  }
  if (c=="metal") {
    both() translate([-40,38.8,33.6]) rotate([0,90,0]) cylinder(r=3.1,h=104,center=true,$fn=18);                               // hose tubes
    for (x=[29,38,47]) translate([x,-41.4,22]) { ycyl(3,-2,3,16); ycyl(3.6,-2.6,-1.6,16); }                                    // outlet valves
  }
  if (c=="tail") both() box([X0+4,31,TOP-3],[3,5,2.6],.6);                                                                     // high-level lamps
  if (c=="black") { translate([24,-39.4,14.6]) cube([28,20,15]); snorkel(); }
}
GUARD = [-56, 20];
module on_tank(h) intersection() { children(); difference() { tank(h); tank(-1); } }
export_part();
