// mixer.scad - three-axle concrete mixer, 3 x 1 tiles
include <truck.scad>
PALETTE = ["#a3e8ad","#e4f9e4","#2f7a3b","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];

TILT = 10.5;                                                   // drum axis rises towards the tail
module along() translate([68,0,65]) rotate([0,-90+TILT,0]) scale([1,1,.945]) children();   // +Z runs from the gearbox to the drum mouth
PROFILE = [[0,0],[16,0],[24,4],[35,20],[41,42],[42.2,62],[42.2,84],[40,106],[35.8,128],[31,148],[27.4,164],[25.8,172]];
module drum(d=0) along() rotate_extrude($fn=56) polygon(concat([[0,0]], [for (p=rows3([for (i=[1:len(PROFILE)-1]) PROFILE[i]],2)) [p[0]+d, p[1]]], [[23.6+d,172.6],[22.8,171],[25,150],[28,120],[0,96]]));
// broad painted bands, flush with the drum, with the lazy twist real drums have
module helix() along() for (k=[0:3]) rotate(k*90+20) linear_extrude(height=166, twist=-115, slices=24) polygon(concat([[0,0]], [for (a=[-21:10.5:21]) 62*[cos(a),sin(a)]]));
module ring_at(s,w) along() translate([0,0,s]) cylinder(r=60,h=w);
module trough(a, b, r) { v=b-a; L=norm(v); translate(a) rotate([0,atan2(v[0],v[2]),0]) difference() {
  cylinder(r1=r+1.6,r2=r,h=L,$fn=28); translate([0,0,-1]) cylinder(r1=r,r2=r-1.6,h=L+2,$fn=28); translate([2,-30,-1]) cube([40,60,L+2]); } }

// ---- rear end, front to back: roller pedestal, side frames, cross-beam and hopper, V collector, swinging chute.
//      The ladder climbs from the mudguard deck to a railed platform beside the hopper.
module funnel(P) skin([for (p=P) [for (t=[0:15:345]) [p[0]+p[2]*cos(t), p[2]*sin(t), p[1]]]]);      // rows: x, z, radius
CONE = [[-88,90,8],[-96,104,11],[-104,113,15.6],[-106,122,17.4]];                             // reaches down into the drum mouth
module hopper_cone() difference() { funnel(CONE); funnel([[-87.4,89,6.4],[-96,104.4,9.4],[-104,113.4,14],[-106.2,123,16]]); }
module collector() both() {
  hull() { box([-101,28,103],[14,3,2.6]); box([-107,5,66],[14,3,2.6]); }
  for (x=[-6.6,6.6]) hull() { box([-101+x,28,106],[1.8,3,8]); box([-107+x,5,69],[1.8,3,8]); } }
module chute(t0,t1) translate([-109,0,0]) rotate(46) translate([109,0,0]) let(a=[-107,0,67], u=[-.88,0,-.47]) trough(a+u*t0, a+u*t1, 10-t0*.05);
PX = [-118,-95];  PY = [31,47.6];  PZ = 79;                    // platform
module platform() {
  difference() { translate([PX[0],PY[0]-2,PZ-3]) cube([PX[1]-PX[0],PY[1]-PY[0]+2,3]); for (x=[PX[0]+3:4:PX[1]-3]) translate([x,PY[0]+1,PZ-.9]) cube([1.8,PY[1]-PY[0]-4,2]); }
  // hoop rails on the outer and front edges; the back edge is left open for the ladder
  path([[PX[0]+1,PY[1]-1.2,PZ-1],[PX[0]+1,PY[1]-1.2,PZ+27],[PX[0]+4,PY[1]-1.2,PZ+31],[PX[1]-4,PY[1]-1.2,PZ+31],[PX[1]-1,PY[1]-1.2,PZ+27],[PX[1]-1,PY[1]-1.2,PZ-1]],1.2,8);
  rod([PX[0]+1,PY[1]-1.2,PZ+15],[PX[1]-1,PY[1]-1.2,PZ+15],1.1,8);
  for (z=[15,28]) rod([PX[1]-1,PY[0],PZ+z],[PX[1]-1,PY[1]-1.2,PZ+z],1.1,8);
  // ladder, its rails carried up as grab handles
  for (y=[33,45]) path([[PX[0]-2,y,40],[PX[0]-2,y,PZ+18],[PX[0]+3,y,PZ+18],[PX[0]+3,y,PZ-1]],1.2,8);
  for (z=[46:7.4:PZ]) rod([PX[0]-2,33,z],[PX[0]-2,45,z],1.1,8);
  translate([-141,20,38.6]) cube([40,22.8,1.8]);                 // deck over the rear mudguards
  for (y=[33,42]) rod([-106,y,40],[-104,PY[0]+1,PZ-2],1.1,8);      // platform braces
}

module extra(c) {
  if (c=="paint") { difference() { drum(); difference() { helix(); drum(-.7); } } collector(); chute(0,36); hopper_cone(); }
  if (c=="light") {
    intersection() { helix(); difference() { drum(0); drum(-.7); } }
    difference() { box([79.4,0,60],[9.6,76,46],3); for (z=[48,60,72]) translate([74,0,z]) cube([1,90,.8],center=true); }      // water tank
  }
  if (c=="metal") {
    intersection() { ring_at(149,7); difference() { drum(2.6); drum(-1); } }                                                 // roller ring
    along() translate([0,0,-6]) cylinder(r=9,h=8,$fn=24);                                                                    // gearbox flange
    both() translate([-80,17,59]) rotate([0,-90+TILT,0]) cylinder(r=5,h=7,center=true,$fn=18);                               // support rollers
    both() rod([79.4,38.4,82],[79.4,38.4,40],.9,8);
  }
  if (c=="dark") {
    hull() { box([66,0,35],[20,30,3]); box([70.6,0,62],[7,22,14]); }                                                         // front pedestal
    hull() { box([-82,0,35],[26,40,4]); box([-81,0,53],[14,46,4]); }                                                         // rear roller pedestal
    both() { hull() { box([-86,24,35],[16,4,4]); box([-99,30.6,108],[8,4,8]); } }                                            // side frames
    difference() { box([-101,0,110],[6,64,6],1); funnel(CONE); }                                                                                             // cross-beam carrying the hopper
    difference() { both() box([-103,16.6,112],[6,5,8],.8); funnel(CONE); }
    hull() { box([-92,0,40],[8,14,8]); box([-107,0,56],[7,10,7]); }                                                          // chute swivel arm
    rod([-94,0,38],[-118.4,-9.8,46.6],1.6,8);                                                                                      // chute strut
    platform();
  }
  if (c=="black") { chute(35.4,46); translate([-84,-36,46]) rotate([0,90,0]) { cylinder(r=5.4,h=30,center=true,$fn=20); for (k=[-9,9]) translate([0,0,k]) cylinder(r=6,h=2,center=true,$fn=20); } }     // chute tip, additive tank
}
export_part();
