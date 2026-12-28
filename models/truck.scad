// truck.scad - the pipeline every 3 x 1 truck runs through: cab, frame, wheels, running gear.
// A truck file includes this, then overrides the tables and adds its body in  extra(c).
include <common.scad>

R = 17.4;  RR = 11.2;  TW = 11.5;
FRONT = 106;  REAR = [-84, -121];                                 // axle positions
TRACK = 42.6;
TAIL_END = -147.5;                                                  // end of the frame
FRAME_TO = 100;
DR = 99;                                                          // rear edge of the door
// cab glass: [belt z, header z, roof z, screen x at belt/header, rear x at belt/header, half width at belt/header]
GH = [58, 85, ROOF, 148.6, 141.4, CR, CR+.6, 43, 41.2];  CORN = [5.4, 3];  CBOW = [6, 1];  CTAPER = 1;
CABIN = let(zb=GH[0], h=GH[1]-GH[0], e=GH[1]+1.4, H=ROOF-e, F=scr(e), B=bak(e), W=wid(e), L=F-B) concat(
  [[11,146,CR,41.4,5.4,3,0], [13.4,148.6,CR,42.6,5.4,3,0], [20,149.85,CR,43,5.4,3,0], [32,149.85,CR,43,5.4,3,0], [44,149.4,CR,43,5.4,3,0]],
  [for (z=[zb-4, zb-1, zb+h*.35, zb+h*.7, GH[1]-1.6, GH[1]-.2, e]) [z, scr(z), bak(z), wid(z), CORN[0], CORN[1], 0]],
  [[e+H*.50, F-2.6, B+.8, W-1.6, 5.4, 3, 0], [e+H*.86, F-7, B+2.6, W-4.6, 5.4, 3, 0], [e+H*.98, F-13, B+6, W-11, 5.4, 3, .1], [e+H*1.02, F-L*.36, B+L*.3, W-20, 5.4, 3, .3]]);
module cabin(d=0) zloft(CABIN, d, bf=CBOW[0], br=CBOW[1], taper=1, bulge=.3);
module shell(d=0) cabin(d);

BUMPER_Z = 31;
CAB = "light";  CHASSIS = "dark";                                 // colour groups
module side_glass() { pane(DR+3, 0, a=0); polygon([[a_line(WZ[0])-9,WZ[0]+1],[a_line(WZ[0])-1,WZ[0]+1],[a_line(WZ[0]-4)-1,WZ[0]-3.4],[a_line(WZ[0])-6,WZ[0]-3.4]]); }
module screen_t(m=.6) let(p=(CORN[0]+3)/2+m) rnd(1.6) polygon([[-wid(57)+p,57],[wid(57)-p,57],[wid(WZ[1])-p,WZ[1]],[-wid(WZ[1])+p,WZ[1]]]);
module glazing() intersection() { cabin(.1); union() { side() side_glass(); fore(130,160) screen_t(); } }
module headlamp() translate([32.6,22.6]) circle(6.4,$fn=32);          // round lamps
module lens() translate([32.6,22.6]) circle(5.3,$fn=32);
module grille() rnd(1.6) polygon([[-31,38],[-33,53],[33,53],[31,38]]);
module slats() for (z=[41.4,45.4,49.4]) bar(0,z,62,1.4,.4);
module lower_grille() bar(0,21.6,42,7.6,1.4);
DOOR_TOP = GH[1]+.9;                                               // just under where the roof starts to round over
module cab_door() gap([[DR,36],[DR,DOOR_TOP],[a_line(DOOR_TOP)+1.5,DOOR_TOP],[a_line(WZ[0]-6)+1.5,WZ[0]-6],[a_line(WZ[0]-6)+1.5,33],[FRONT+R+3.2,33.4],[DR,36]]);
module door() cab_door();
module extra(c) {}  module minus(c) {}
module cab_well() { side() translate([FRONT,R]) circle(R+2.6,$fn=44); translate([CR-20,-60,0]) cube([FRONT-CR+20,120,R+4]); translate([CR-20,-60,0]) cube([FRONT-R-CR+21,120,32]); }
module roof_kit(c) {}
// Amber roof lamps as US and Canadian rules set them for wide trucks: three identification lamps
// grouped on the centreline, 6-12 in apart (9.6 units here is about 11 in), and a clearance lamp at each corner.
MARKERS = [-34.2,-9.6,0,9.6,34.2];
module markers(m=0) fore(115,165) for (y=MARKERS) bar(y,92,6.6-2*m,3.5-2*m,.8);

module colour(c) {
  difference() {
    union() {
      if (c==CAB) difference() {
        cabin();
        translate([60,-60,-5]) cube([110,120,BUMPER_Z+5]);
        cut_cabin(1.4) glazing();
        cut(DD) side() door();
        cut(.8) fore(130,160) stroke([[-39,55.4],[39,55.4]]);
        cut(1.6) fore(130,160) grille();
        cut(1.6) fore(130,160) mir() headlamp();
        cab_well();
      }
      if (c==CHASSIS) {
        difference() {
          intersection() { union() { cabin(.35); } translate([60,-60,-5]) cube([110,120,BUMPER_Z+4.4]); }
          cut(1.6) fore(130,160) { mir() headlamp(); lower_grille(); }
          cut(3) side() for (z=[17,24.4]) bar(133,z,11,3.6,.8);                  // cab steps
          cab_well();
        }
        on(.8,1) markers();
        intersection() { on(.8,1.4) side() difference() { translate([FRONT,R]) circle(R+7.4,$fn=44); translate([FRONT,R]) circle(R+2.6,$fn=44); } translate([CR-1,-60,12]) cube([80,120,60]); }   // front arch band
        on(.7,.8) side() { bar(DR+7,51.6,7,1.8,.6); }                             // handles
        hull() both() { translate([146.6,33,86.4]) sphere(1.1,$fn=10); translate([140,38,88.4]) sphere(1.3,$fn=10); translate([147.6,10,86.4]) sphere(1.1,$fn=10); translate([141,10,88.4]) sphere(1.3,$fn=10); } // sun visor
        truck_mirrors("dark");
        frame(); guard_posts();
      }
      if (c=="glass") { on_cabin(-.4,1.4) glazing(); truck_mirrors("glass"); }
      if (c=="black") {
        on(-.6,1.6) fore(130,160) { grille(); mir() headlamp(); lower_grille(); }
        intersection() { difference() { cabin(.4); cabin(-.6); } fore(135,165) for (y=[5,-28]) translate([y,59]) stroke([[0,0],[24,4]],1); }
        wheels("tyre"); running_gear(); tanks("black");
      }
      if (c=="light") wheels("rim");
      if (c==CAB) on(-.1,1.4) fore(130,160) slats();
      if (c=="metal") { on(.35) fore(130,160) translate([0,45.4]) circle(3,$fn=20); guard_rails(); tanks("metal"); }
      if (c=="lamp") { on(.2,1.5) fore(130,160) mir() lens(); }
      if (c=="amber") on(2,1) markers(.5);
      if (c=="tail") tail_lamps();
      roof_kit(c);
      extra(c);
    }
    minus(c);
  }
}

// ---- mirrors: tall housings on two arms, reaching the full 1-tile width
module truck_mirrors(k) both() translate([143,46.7,0]) {
  if (k=="dark") { box([0,0,70],[4.2,6.6,17],1.5); box([0,0,57.4],[4,6.4,5.4],1.4); rod([-1,-8,79],[0,-.6,76],.7,8); rod([-1,-6,55.6],[0,-.6,57],.7,8); }
  if (k=="glass") box([-2.1,0,70],[.5,4.8,14.4]);
}
// ---- ladder frame
module frame() {
  both() { translate([TAIL_END,13,24]) cube([FRAME_TO-TAIL_END,3.4,9]); }
  for (x=[TAIL_END+3,-102,-50,0,46]) translate([x,-14,25]) cube([3.4,28,6.6]);
  for (x=REAR) translate([x,0,R]) { ycyl(3,-30,30,14); hull() { ycyl(6.4,-3,3,16); translate([5,0,0]) ycyl(4,-3,3,16); } }
  translate([FRONT,0,R]) ycyl(3,-30,30,12);
  underrun();
}
module underrun() {
  box([TAIL_END-.6,0,17.4],[2.6,80,5.4],.8);
  both() translate([TAIL_END-1,16,17]) cube([3,3,9]);
}
module tail_lamps() both() box([TAIL_END-1.8,33,26],[1.4,15,5.4],.6);
GUARD = [-56, 40];                                                // side under-run guards, x range
module guard_rails() both() for (z=[16.6,25]) box([(GUARD[0]+GUARD[1])/2,41,z],[GUARD[1]-GUARD[0],1.6,4.4],.6);
module guard_posts() both() for (x=[GUARD[0]+8,GUARD[1]-8]) { translate([x-1,15,22]) cube([2.4,25,3]); translate([x-1,38.6,15]) cube([2.4,1.8,12]); }
TANK_X = 66;                                                      // fuel tank (driver's side) and air tanks (other side)
module tanks(k) { if (k=="metal") mirror([0,1,0]) fuel_tank(TANK_X,24); if (k=="black") mirror([0,1,0]) air_tanks(TANK_X); }
module snorkel() { box([CR-3.6,-33,66],[5.4,10,56],2); box([CR-3,-33,97],[7,13,9],2); }     // air intake behind the cab
module running_gear() {
  both() for (x=REAR) translate([x,0,R]) difference() {                          // rear mudguards
    ycyl(R+3.6,18,43.4,40); ycyl(R+2.4,17,44,40); translate([-40,0,-60]) cube([80,60,66]); }
  both() translate([REAR[1]-R-4,18.4,9]) cube([1,24.6,17]);                      // mud flaps
  both() translate([TAIL_END-1.4,33,26]) cube([1.6,17,7],center=true);
  difference() { intersection() { side() translate([FRONT,R]) circle(R+3.4,$fn=44); translate([CR-2.4,-42.6,14]) cube([60,85.2,34]); cabin(-.4); }  // front arch liner
    side() translate([FRONT,R]) circle(R+2.4,$fn=44); }
  translate([CR+1,-20,20]) cube([48,40,11]);
}
module fuel_tank(x, L) { fore(x-L/2,x+L/2) translate([32,22]) rnd(3.4) square([21.4,18.4],center=true); for (k=[-.3,.3]) fore(x+k*L-1,x+k*L+1) translate([32,22]) rnd(4) square([22.8,19.8],center=true); }
module air_tanks(x) for (z=[15.6,26]) translate([x,-33,z]) rotate([0,90,0]) hull() { cylinder(r=4.8,h=20,center=true,$fn=20); cylinder(r=3,h=23.4,center=true,$fn=20); }

// ---- wheels
module rim_front() { _barrel(RR,TW,32); difference() { union() { ycyl(RR-.6,-4.4,-3,32); _hub(6.6,-2.4,2.4); _hub(3.6,.2,4); _hub(2.2,1,1); for (i=[0:7]) rotate([0,i*45,0]) translate([0,0,5.2]) ycyl(.62,-3,-1.5,6); }
  for (i=[0:7]) rotate([0,i*45+22.5,0]) translate([0,0,8.4]) ycyl(1.2,-9,9,8); } }
module rim_rear()  { _barrel(RR,TW,32); difference() { ycyl(RR-.6,-8.6,-7.2,32); for (i=[0:7]) rotate([0,i*45+22.5,0]) translate([0,0,7.8]) ycyl(1.35,-9,9,8); }
  ycyl(4.6,-8,-2.6,20); ycyl(3.2,-8,-1.8,16); for (i=[0:7]) rotate([0,i*45,0]) translate([0,0,6]) ycyl(.6,-8,-6.2,6); }
module truck_tyre() { _lathe(36) polygon([[RR,-1.2],[RR+.7,-.5],[R*.86,0],[R-1.0,-.9],[R,-2.4],[R,-TW+2.4],[R-1,-TW+.9],[R*.86,-TW],[RR+.7,-TW+.5],[RR,-TW+1.2]]); ycyl(RR+.2,-TW*.94,-TW*.8,24); }
module wheels(k) both() {
  translate([FRONT,TRACK,R]) if (k=="tyre") truck_tyre(); else rim_front();
  for (x=REAR) translate([x,TRACK,R]) if (k=="tyre") { truck_tyre(); translate([0,-TW-1.2,0]) truck_tyre(); } else rim_rear();
}
