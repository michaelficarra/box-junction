// semi.scad - articulated lorry: sleeper tractor and box trailer, 3 x 1 tiles
include <truck.scad>
PALETTE = ["#e79a55","#fbe9d3","#8a4310","#16293a","#1a1e23","#d5d9dd","#fff8e2","#d8323c","#ff9322"];
CR = 78; ROOF = 97; FRONT = 111; REAR = [47]; FRAME_TO = 100; TAIL_END = 22;   // tractor
TRAILER = [-90, -127];                                         // trailer axles
module headlamp() hull() for (y=[26,35.4]) translate([y,22.8]) circle(5.2,$fn=28);          // twin round lamps
module lens() for (y=[25.9,35.5]) translate([y,22.8]) circle(4.2,$fn=28);

BX0 = -148; BX1 = 65; BZ0 = 41; BZ1 = 120; BW = 44.4;                               // trailer box
// ---- curtainside trailer: roof and corner posts are rigid, the sides are loose fabric
PITCH = 14.4;                                                          // strap spacing
CX0 = BX0+8;  CX1 = BX1-8;                                             // curtain, front and rear edges
CZ0 = 45;  CZ1 = 112.6;
STRAPS = [for (x=[CX0+5.4:PITCH:CX1-2]) x];
// fabric: folds hang from the track, pulled in at each strap, looser towards the hem
function fold(x,z) = let(u=(CZ1-z)/(CZ1-CZ0), p=360*(x-CX0-5.4)/PITCH)
  42.1 + (.4+.6*u)*(-1.15*cos(p) + .65*sin(p*2.3+50+z*1.3) + .35*sin(p*3.7-z*2.1));
module curtain() let(Z=[0,.12,.35,.6,.82,1])
  skin([for (i=[0:4:100]) let(t=i/100) each [for (h=[0:3]) if (i<100 || h==0) let(x=CX0+(CX1-CX0)*(t+h*.01)) concat([[x,38,CZ0]], [for (v=Z) let(z=CZ0+(CZ1-CZ0)*v) [x,fold(x,z),z]], [[x,38,CZ1]])]]);
RIBS = [for (i=[0:13]) BX0+5+i*14.5];                                  // roof bows
module corrugated(w, h) linear_extrude(h) for (y=[-w/2:6.4:w/2-2]) translate([0,y]) polygon([[-2,0],[0,0],[1.7,1.1],[1.7,3.3],[0,4.4],[-2,4.4]]);
module underrun() {}
module tail_lamps() { both() { box([BX0-1.2,35,30],[1.6,15,5.4],.6); box([BX0-.6,38,BZ1-2.6],[1,4,1.6],.3); } }
module roof_kit(c) if (c=="paint") difference() {                                       // wind deflector
  hull() { both() { translate([83,37,ROOF-4]) sphere(2.4,$fn=12); translate([131,31,ROOF-3.4]) sphere(2,$fn=12); translate([82.4,36,113]) sphere(3,$fn=12); translate([92,33,114]) sphere(3,$fn=12); translate([113,31.6,107]) sphere(3,$fn=12); } }
  side(-31,31) polygon([[68,ROOF-8],[68,ROOF+18],[79,ROOF+12],[79,ROOF-8]]);
}
module door() { stroke([[DR,88],[DR,36]]); stroke([[a_line(WZ[0]-6)+1.8,33],[a_line(WZ[0]-6)+1.8,57]]); stroke([[DR,36],[FRONT+R+3.2,33.4],[a_line(WZ[0]-6)+1.8,33]]);
  seam(.6) bar(88.6,42,13,12,1.4); }                                // sleeper locker
module extra(c) {
  if (c=="paint") {
    both() curtain();
    difference() { box([(BX0+BX1)/2,0,117.7],[BX1-BX0,2*BW,4.6],1.2); plan(119.2,130) for (x=RIBS) bar(x+7.3,0,12.2,78,.8); }       // roof frame and bows
    difference() { translate([BX0+.6,-39,BZ0+3.6]) cube([5,78,72]); fore(BX0-1,BX0+1.6) { translate([-.45,BZ0+3]) square([.9,74]); mir() seam(.9) bar(19.6,81,36.4,69,1); } }   // rear doors
  }
  if (c=="light") {
    plan(118.4,119.6) for (x=RIBS) bar(x+7.3,0,12.2,78,.8);                                                                          // translucent roof panels
    both() { box([BX0+3.6,41.2,80],[7.2,6.4,72],1.1); box([BX1-3.6,41.2,80],[7.2,6.4,72],1.1); }                                     // corner posts
    translate([BX1-4,-39,BZ0+3]) cube([3,78,72]); translate([BX1-1.6,0,BZ0+3]) corrugated(76,72);                                     // ribbed front bulkhead
  }
  if (c=="dark") {
    translate([BX0+6,-39.6,BZ0+2]) cube([BX1-BX0-12,79.2,73]);                                                                        // load, only seen as shadow behind the curtain track
    difference() { box([(BX0+BX1)/2,0,BZ0+1.4],[BX1-BX0,87.4,5.6],.8); translate([BX0+6,-36,BZ0-9]) cube([BX1-BX0-12,72,9]); }        // side raves the straps hook under
    both() for (x=STRAPS) { box([x,44.4,49.4],[2.8,1.5,17]); box([x,43.6,BZ0-2.4],[2.8,3,1.8]); }                                // straps
    both() { translate([BX0+4,13,33]) cube([BX1-BX0-14,3.4,8.4]);
      for (y=[9,22]) for (z=[58,80,102]) box([BX0+.1,y,z],[1.6,3.4,2],.3);
      for (x=[-52,-10]) { translate([x-1,15,36]) cube([2.4,25,3]); translate([x-1,38.6,15]) cube([2.4,1.8,24]); } }
    for (x=TRAILER) translate([x,0,R]) ycyl(3,-30,30,12);
    box([BX0+1.6,0,17.4],[2.6,80,5.4],.8); both() translate([BX0+1,16,17]) cube([3,3,17]);
    both() for (x=TRAILER) translate([x-4,14,R]) cube([8,4,18]);
  }
  if (c=="metal") {
    both() { for (y=[9,22]) rod([BX0-.6,y,BZ0+3],[BX0-.6,y,BZ1-5],.9,8);                // door lock bars
      for (x=STRAPS) box([x,45.2,50],[4.2,1.4,3.4]);                                                                       // strap buckles
      translate([71.6,37.6,30]) cylinder(r=2.6,h=82,$fn=18); translate([71.6,37.6,58]) cylinder(r=3.6,h=36,$fn=18);     // stacks and heat shields
      translate([8,27,4]) { cube([4.4,4.4,34]); translate([-2,-2,-1.4]) cube([8.4,8.4,1.6]); } }                         // landing legs
    fuel_tank(79,24);  mirror([0,1,0]) fuel_tank(79,24);
    both() for (z=[16.6,25]) box([-31,41,z],[60,1.6,4.4],.6);                                                       // side rails
  }
  if (c=="black") {
    both() translate([47,0,R]) difference() { ycyl(R+3.6,18,43.4,40); ycyl(R+2.4,17,44,40); translate([-40,0,-60]) cube([80,60,66]); }     // drive-axle mudguards
    both() for (x=TRAILER) translate([x,0,R]) difference() { ycyl(R+3.6,18,43.4,40); ycyl(R+2.4,17,44,40); translate([-40,0,-60]) cube([80,60,66]); }
    both() translate([TRAILER[1]-R-1.6,18.4,9]) cube([1,24.6,17]);
    both() for (x=TRAILER) translate([x,TRACK,R]) { truck_tyre(); translate([0,-TW-1.2,0]) truck_tyre(); }
    translate([0,0,33]) linear_extrude(5) hull() { translate([47,0]) circle(17,$fn=28); translate([28,-10]) square([4,20]); }         // fifth wheel
    translate([47,0,33]) cylinder(r=5,h=9,$fn=20);
    both() translate([BX0-.4,35,30]) cube([1.6,17,7],center=true);
  }
  if (c=="light") both() for (x=TRAILER) translate([x,TRACK,R]) rim_rear();
}
module running_gear() { difference() { intersection() { side() translate([FRONT,R]) circle(R+3.4,$fn=44); translate([CR-2.4,-42.6,14]) cube([60,85.2,34]); cabin(-.4); } side() translate([FRONT,R]) circle(R+2.4,$fn=44); }
  translate([CR+1,-20,20]) cube([54,40,11]); }
GUARD = [0,0];
module guard_rails() {}  module guard_posts() {}  module tanks(k) {}
module frame() { both() translate([TAIL_END,13,24]) cube([FRAME_TO-TAIL_END,3.4,8]); translate([TAIL_END,-14,25]) cube([3.4,28,6.6]); translate([70,-14,25]) cube([3.4,28,6.6]);
  translate([47,0,R]) { ycyl(3,-30,30,14); ycyl(6.4,-3,3,16); } translate([FRONT,0,R]) ycyl(3,-30,30,12); }
export_part();
