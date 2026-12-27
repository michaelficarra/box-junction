// tipper.scad - three-axle tipper with a load of rubble, 3 x 1 tiles
include <truck.scad>
PALETTE = ["#dc9ad2","#f9e8f6","#8b2c7e","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];

BX0 = -147;  BX1 = 76;  Z0 = 39;  Z1 = 88;                              // tipping body
module hopper(d=0) hull() both() { translate([BX0-d,0,Z0-d]) cube([BX1-BX0-9+2*d,40+d,1]); translate([BX0-d,0,Z1-1]) cube([BX1-BX0+2*d,43.6+d,1]); translate([BX0-d,0,Z0+7]) cube([BX1-BX0-7+2*d,41.8+d,1]); }
RIBS = [for (i=[0:11]) BX0+11+i*17.7];
// a rock is an icosahedron with every corner pushed in or out at random
GR = 1.618;
ICO = [[-1,GR,0],[1,GR,0],[-1,-GR,0],[1,-GR,0],[0,-1,GR],[0,1,GR],[0,-1,-GR],[0,1,-GR],[GR,0,-1],[GR,0,1],[-GR,0,-1],[-GR,0,1]];
ICOF = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
module rock(seed, r) let(v=rands(.62,1.16,12,seed), t=rands(0,360,3,seed+1)) rotate(t) scale([1,1,.86])
  polyhedron([for (i=[0:11]) ICO[i]/1.902*r*v[i]], [for (f=ICOF) [f[2],f[1],f[0]]]);
// heaped load, three staggered layers of rock so no flat floor shows from above
function heap(x,y) = 74+15*(1-pow(y/42,2))*(1-pow((x+36)/118,4));
LAYERS = [[0,0,-8,10.4,1],[.5,.5,-1.5,9.6,1],[.2,.6,4.5,8.6,.62]];              // grid offset x, y, height, size, share kept
module load(pick) for (k=[0:2], i=[0:17], j=[-3:1:3]) let(L=LAYERS[k], q=rands(-1,1,5,i*7+j*2+200+k*911),
    x=BX0+9+(i+L[0])*11.8+q[0]*2.4, y=(j+L[1])*12.4+q[1]*2.4)
  if ((q[3]>.05)==pick && q[4]<2*L[4]-1 && abs(y)<41 && x<BX1-4) translate([x,y,heap(x,y)+L[2]+q[2]*1.8]) rock(i*7+j*2+200+k*911, L[3]+q[3]*1.6);

module extra(c) {
  if (c=="paint") {
    difference() {
      union() { hopper();
        both() for (x=RIBS) hull() { translate([x-2.6,38,Z0+4]) cube([5.2,6.4,1]); translate([x-1.8,40,Z0+4]) cube([3.6,5.8,1]); translate([x-2.6,40,Z1-3]) cube([5.2,5.4,1]); translate([x-1.8,40,Z1-3]) cube([3.6,6.8,1]); }
        both() box([(BX0+BX1)/2,43.6,Z1-.6],[BX1-BX0,6,5],1);                                              // top rail
        hull() { box([BX1-2,0,Z1],[4,87,4],1); box([BX1+2.4,0,Z1+13],[4,83,3],1); }                         // headboard
        hull() { box([BX1+2.4,0,Z1+13],[4,83,3],1); box([BX1+22,0,Z1+15.6],[4,79,2.4],1); }                 // cab guard
        both() side(39.6,41.8) polygon([[BX1-24,Z1],[BX1-8,Z1+13.4],[BX1+2,Z1+14.4],[BX1+22,Z1+16],[BX1+22,Z1+13],[BX1+3,Z1]]); }  // its cheeks
      hull() both() { translate([BX0+3,0,Z0+3]) cube([BX1-BX0-15,37.4,1]); translate([BX0+3,0,Z1+3]) cube([BX1-BX0-6,41,1]); }
      for (y=[-27,0,27]) translate([BX0-.1,y,64]) cube([1.8,23,38],center=true);                              // tailgate panels
    }
    intersection() { load(false); translate([BX0+1,-42,60]) cube([BX1-BX0-2,84,60]); }
  }
  if (c=="light") intersection() { load(true); translate([BX0+1,-42,60]) cube([BX1-BX0-2,84,60]); }
  if (c=="dark") {
    hull() { box([-36,0,60],[211,79,2]); box([-36,0,70],[140,40,2]); }                                                           // fill under the rocks
    both() { translate([-146,13,32.6]) cube([213,4,7]); translate([-146,36.4,Z0-2.4]) cube([211,4,3.6]); }                    // sub-frame, bottom rail
    for (x=[-130:25:72]) translate([x,-38,Z0-2]) cube([4,76,2.4]);
    both() { box([BX0-.6,41,Z1-1],[3,5,6],1); box([BX0-.6,38,Z0+3],[3,5,6],1); rod([BX0-.8,38,Z0+4],[BX0-.8,41,Z1-2],.8,6); }  // tailgate hinges and latches
    both() side(38,43) rnd(1) polygon([[BX0-.9,Z1-3],[BX0-.9,Z1+7],[BX0+4,Z1+8],[BX0+11,Z1+1],[BX0+11,Z1-3]]);                 // tailgate hinge ears
  }
  if (c=="metal") { translate([81.4,0,30]) { cylinder(r=5,h=26,$fn=24); cylinder(r=4,h=44,$fn=24); cylinder(r=3,h=66,$fn=20); } }      // tipping ram
  if (c=="black") snorkel();
}
export_part();
