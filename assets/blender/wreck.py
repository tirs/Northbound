"""Build the Glacier Air crash site and emergency case. Run with Blender in background mode."""

import argparse
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "models"
OUT.mkdir(parents=True, exist_ok=True)
args = argparse.ArgumentParser()
args.add_argument("--preview", type=str)
args.add_argument("--camera", nargs=3, type=float, default=[10, -12, 4])
args.add_argument("--case", action="store_true")
options = args.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(8467)
uniform, choose = random.uniform, random.choice
cos, sin, pi = math.cos, math.sin, math.pi
V = Vector
frame = Matrix.Identity(4)


def rgb(value):
    return V([(c / 255) ** 2.2 for c in bytes.fromhex(value)])


enamel = rgb("ded7bd")
snow = rgb("e6eeef")
frost = rgb("acbbc2")
red = rgb("b6291d")
wine = rgb("731410")
navy = rgb("243341")
soot = rgb("242223")
iron = rgb("3b4146")
steel = rgb("717e82")
alloy = rgb("a7b1ad")
amber = rgb("f3af32")
orange = rgb("fa5711")
rubber = rgb("161820")
black = rgb("090f13")
window = rgb("1c343f")
wire = rgb("b67b47")
mats = {}


def material(name, metallic, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    attribute = nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Color"
    p = nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    m.node_tree.links.new(attribute.outputs["Color"], p.inputs["Base Color"])
    mats[name] = m


material("Paint", 0.14, 0.64)
material("Steel", 0.69, 0.37)
material("Glass", 0.4, 0.19)
material("Matte", 0, 0.89)
data = {}


def face(points, c, m="Paint", smooth=False):
    vertices, indices, faces, colors, smoothing = data.setdefault(m, ([], {}, [], [], []))
    ids = []
    palette = []
    for j, pos in enumerate(points):
        key = tuple(round(a, 6) for a in (frame @ V(pos)))
        if key not in indices:
            indices[key] = len(vertices)
            vertices.append(key)
        if indices[key] not in ids:
            ids.append(indices[key])
            shade = c[j] if isinstance(c, list) else c
            palette.extend((*shade, 1.0))
    if len(ids) >= 3:
        faces.append(ids)
        colors.extend(palette)
        smoothing.append(smooth)


def finish(name):
    objs = []
    for material_name, (vertices, _, faces, colors, smooth) in data.items():
        mesh = bpy.data.meshes.new(name + " " + material_name)
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(mats[material_name])
        mesh.polygons.foreach_set("use_smooth", smooth)
        attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        attr.data.foreach_set("color", colors)
        mesh.validate(clean_customdata=False)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.select_set(True)
        objs.append(obj)
    print(name, "triangles", sum(len(o.data.loops) - 2 * len(o.data.polygons) for o in objs))
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name + ".glb")), export_format="GLB",
                              use_selection=True, export_yup=True, export_vertex_color="ACTIVE",
                              export_texcoords=False, export_animations=False, export_cameras=False,
                              export_extras=False, export_lights=False)
    data.clear()
    bpy.ops.object.select_all(action="DESELECT")
    return objs


def tform(location, angles=(0, 0, 0)):
    return Matrix.Translation(V(location)) @ Euler(angles).to_matrix().to_4x4()


def bevel_loop(x0, x1, y0, y1, r):
    return [(x0+r, y0), (x1-r, y0), (x1, y0+r), (x1, y1-r),
            (x1-r, y1), (x0+r, y1), (x0, y1-r), (x0, y0+r)]


def bridge(a, b, color, m="Paint", smooth=True, close=True):
    for i in range(0 if close else 1, len(a)):
        face([a[i-1], a[i], b[i], b[i-1]], color, m, smooth)


def box(pos, size, c, bevel=0, m="Paint", rot=(0, 0, 0)):
    x, y, z = [a / 2 for a in size]
    r = min(bevel, x * .8, y * .8)
    transform = tform(pos, rot)
    points = bevel_loop(-x, x, -y, y, r) if r else [(-x,-y), (x,-y), (x,y), (-x,y)]
    a, b = [[transform @ V((u, v, h)) for u, v in points] for h in (-z,z)]
    bridge(a, b, c, m, False)
    face(a[::-1], c, m)
    face(b, c, m)


def spindle(origin, axis, profile, c, n=12, m="Steel", caps=True):
    d = V(axis).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    basis = [u*cos(2*pi*i/n) + v*sin(2*pi*i/n) for i in range(n)]
    prev = None
    for h, r in profile:
        loop = [V(origin) + d*h + p*r for p in basis]
        if prev is None:
            if caps:
                face(loop[::-1], c, m)
        else:
            bridge(prev, loop, c, m)
        prev = loop
    if caps:
        face(prev, c, m)


def tube(a, b, r, c=iron, n=6, m="Steel", caps=False):
    d = V(b) - V(a)
    if d.length > .0001:
        spindle(a, d, [(0,r), (d.length,r)], c, n, m, caps)


def line(points, r, c=iron, n=5, m="Steel"):
    for a, b in zip(points, points[1:]):
        tube(a, b, r, c, n, m)


def loop(points, r, c=iron, n=5, m="Steel"):
    line(points + [points[0]], r, c, n, m)


def quad(a, b, c, d, color, m="Paint"):
    face([a,b,c,d], color, m)


def case():
    for z, h, co in [(0.105,.20,orange*.78),(.212,.016,rubber),(.264,.09,orange),(.31,.009,orange*.85)]:
        box((0,0,z), (.66,.40,h), co, .04, "Matte")
    for x in [-.264, -.156, .156, .264]:
        for z,h in [(.109,.191),(.264,.085)]:
            box((x,0,z), (.048,.425,h), orange, .01, "Matte")
        box((x,0,.31), (.048,.42,.02), orange, .012, "Matte")
    for x in [-.21,.21]:
        box((x,-.21,.208), (.064,.029,.119), rubber,.004,"Matte")
        box((x,-.226,.205), (.046,.011,.075), iron,.002,"Steel")
        for z in [.158,.232]:
            tube((x-.035,-.232,z), (x+.035,-.232,z), .007, steel,8,"Steel",True)
        tube((x-.049,.207,.211), (x+.049,.207,.211), .015, rubber,10,"Matte",True)
    for x in [-.093,.093]:
        box((x,-.219,.169), (.039,.043,.055), rubber,.003,"Matte")
        tube((x,-.23,.169), (x,-.272,.169), .013,iron)
    tube((-.11,-.272,.169), (.11,-.272,.169), .02,rubber,10,"Matte",True)
    box((0,0,.316), (.218,.227,.005), enamel,.017)
    for a,b in [(.153,.045),(.045,.153)]:
        box((0,0,.32), (a,b,.002), red)
    for x in [-.339,.339]:
        for y in [-.103,.103]:
            box((x,y,.161), (.024,.051,.301), orange,.006)
        box((x,0,.102), (.025,.13,.041), enamel)
    return finish("case")


cases = case()
for obj in cases:
    obj.hide_render = not options.case
    obj.hide_set(not options.case)

# Axial stations define the transition from round firewall to square cabin to tapered tail.
stations = [
    (-2.68,.709,.72,-.02,.89), (-2.45,.714,.74,-.01,.81),
    (-2.06,.689,.73,-.009,.68), (-1.68,.667,.747,0,.53),
    (-1.16,.68,.827,.017,.47),(-.26,.687,.842,.01,.48),
    (.62,.675,.825,.013,.51), (1.37,.601,.741,.058,.61),
    (1.86,.537,.661,.103,.69), (3,.387,.495,.186,.83),
    (4.65,.192,.26,.29,.94), (5.27,.14,.16,.32,1),
    (5.65,.058,.068,.33,1), (5.76,.005,.006,.33,1)
]


def station(y):
    for s,t in zip(stations,stations[1:]):
        if s[0] <= y <= t[0]:
            u = (y-s[0]) / (t[0]-s[0])
            return [a+(b-a)*u for a,b in zip(s[1:],t[1:])]
    return (0,0,0,1)


def hull(y, a, offset=0):
    w,h,z,e = station(y)
    x = sin(a)
    t = cos(a)
    return V((math.copysign(abs(x)**e, x)*(w+offset), y,
              z + math.copysign(abs(t)**e,t)*(h+offset)))


def side(sign, y, z, pad=0):
    w,h,z0,e = station(y)
    x = w * abs(1-min(abs((z-z0)/h),1)**(2/e))**(.5*e)
    return V((sign*(x+pad), y, z))


frame = tform((0,0,1.308), (.202,.117,-.015))
plane = frame.copy()
angles = sorted([2*pi*i/36 for i in range(36)] + [1.596,1.624,1.683,pi*2-1.596,pi*2-1.624,pi*2-1.683])
rows = []
for s,t in zip(stations, stations[1:]):
    count = math.ceil((t[0]-s[0])/.16)
    rows.extend([s[0]+(t[0]-s[0])*i/count for i in range(count)])
rows.append(stations[-1][0])
for y1,y2 in zip(rows, rows[1:]):
    for i,a in enumerate(angles):
        b = angles[(i+1)%len(angles)]
        mid = a+.04 if b<a else (a+b)/2
        v = cos(mid)
        base = enamel if v>0 else red if v>-.025 or -.176<v<-.11 else navy if v>-.051 else enamel if v>-.11 else red
        if -2.3 < y1 < -1.43 and v>.36:
            base = iron
        if y1>4.55:
            base = red if y1<4.95 or y1>5.18 else enamel
        stain = (.15 + .81*min(1, max(0, (y1+2.53+uniform(-.19,.19))/.65))) if y1 < -1.5 else 1
        base = base * uniform(.915,1.0) * stain * (.60+.4*min(1,max(0,v+1)))
        face([hull(y1,a),hull(y1,b),hull(y2,b),hull(y2,a)],base,"Paint",True)

# Skin joints, glazing beads, rear service hatch and door hardware.
for j,y in enumerate([-2.4,-1.986,-1.14,-.212,.726,1.55,2.37,3.163,3.975,4.594]):
    loop([hull(y,a,.002) for a in angles],.004,iron)
    for n in range(1,30):
        a = n*2*pi/30
        tube(hull(y+.02,a,.002),hull(y+.02,a,.008),.008,steel,5,"Steel",True)


def pane(pts, broken=False, split=False):
    pts = list(map(V,pts))
    center = sum(pts,V())/len(pts)
    face(pts, [window*(1.36+1.14*(p.z-center.z)) if not broken else black for p in pts],"Glass")
    loop(pts,.026,black,7,"Matte")
    loop(pts,.019,alloy,7)
    if not broken and not split:
        return
    center += (pts[1]-center)*.18
    arm = []
    p0 = pts[0]
    for i,p in enumerate(pts):
        a = pts[i-1]
        for j in range(4):
            k = a.lerp(p, j/4)
            rim = center.lerp(k,uniform(.18,.56) if broken else .018)
            arm.append((k,rim))
    for i,(k,rim) in enumerate(arm):
        last,tip = arm[i-1]
        if broken and i not in [3,7,9]:
            face([last,k,rim,tip], window*uniform(.8,1.83),"Glass")
            tube(rim,tip,.0038,frost,4)
        if i%2:
            kink = rim.lerp(k,uniform(.15,.81))
            kink += (p0-k)*.06
            line([k,kink,rim],uniform(.0018,.0033),frost,4)
            if i%3:
                tube(kink,kink.lerp(last,.64),.0017,alloy,4)


for s in [-1,1]:
    def sp(y,z,p=.024):
        return side(s,y,z,p)
    def wrap(y1,y2,z1,z2,r,pad):
        return [sp(y,z,pad) for y,z in bevel_loop(y1,y2,z1,z2,r)]
    loop(wrap(-1.27,-.254,-.56,.76,.083,.009),.012,iron)
    loop(wrap(-.174,1.016,-.516,.711,.085,.009),.014,iron)
    pane([sp(y,z,.049) for y,z in [(-1.207,.19),(-1.134,.106),(-.37,.106),(-.33,.15),
                                     (-.33,.68),(-.382,.726),(-.956,.72),(-1.193,.395)]],s>0,s<0)
    pane(wrap(-.092,.91,.124,.685,.066,.057),False,s>0)
    pane(wrap(1.108,1.697,.143,.62,.087,.083))
    for y in [-.37,.826]:
        tube(sp(y,-.026),sp(y,-.026,.084),.023,iron,8)
        tube(sp(y,-.026,.084),sp(y-.147,-.026,.084),.016,steel,8)
    for y in [-1.256,-.163]:
        for z in [-.37,.04]:
            tube(sp(y,z),sp(y,z+.086),.025,alloy,8,"Steel",True)
    line([sp(-1.128,-.532),sp(-1.12,-.648,.389),sp(-.42,-.648,.389),sp(-.412,-.536)],
         .026,iron,8)
    for i in range(73):
        y = uniform(-2.37,1.97)
        z = uniform(-.482,.048)
        h = uniform(.008,.066)
        v = uniform(.035,.323)
        a,b,c = sp(y,z,.003),sp(y+v,z-.042,.006),sp(y+.013,z-h,.003)
        if i%3:
            face([a,b,c],choose((iron,wine,steel,soot)))
    for j in range(7):
        p = sp(-2.247+j*.061,-.031,.01)
        box(p,(.052,.046,.295),iron,.007,rot=(0,0,-.16*s))
        box(p+V((s*.024,-.012,0)),(.014,.017,.294),steel,.004)


# Front panes lean forward into the crumpled engine bay.
for s in [-1,1]:
    pane([(s*.027,-1.994,.798),(s*.515,-1.921,.709),(s*.602,-1.342,.855),
          (s*.512,-1.173,.886),(s*.028,-1.141,.909)],s<0,True)
    pane([(s*.522,-1.929,.711),(s*.601,-1.355,.863),(s*.717,-1.077,.674),
          (s*.708,-1.282,.339),(s*.713,-1.402,.301)],True)
    tube((s*.491,-2.283,.618),(s*.511,-1.654,.802),.014,black)
    line([(s*.598,-1.371,.619),(s*.711,-1.403,.801),(s*.907,-1.241,.858),
          (s*.956,-1.083,.804)],.027,red,7,"Paint")

# Stenciled aircraft registration follows the tapered fuselage.
glyphs = {
    'N': [[(0,0),(0,1),(.63,0),(.63,1)]],
    '6': [[(.58,.93),(.42,1),(.13,.98),(.03,.79),(.03,.13),(.14,.01),(.48,.01),
           (.59,.13),(.59,.409),(.47,.57),(.01,.55)]],
    '1': [[(.093,.81),(.316,1),(.316,0)],[(.021,0),(.6,0)]],
    '7': [[(.02,1),(.602,1),(.167,0)]],
    'K': [[(.019,0),(.019,1)],[(.638,1),(.02,.452),(.616,0)]],
}
for s in [-1,1]:
    for j,character in enumerate("N617K"):
        for strip in glyphs[character]:
            coords = []
            for x,z in strip:
                y = 2.852+(j*.861+x-2.02)*.385*s
                point = V((y,.151+.099*(y-2.05)+z*.254))
                if coords:
                    a = V((coords[-1].y,coords[-1].z))
                    coords.extend(side(s,*a.lerp(point,u),.019) for u in [.25,.5,.75] if (a-point).length>.146)
                coords.append(side(s,*point,.019))
            line(coords,.019,navy,6,"Paint")

# Circular engine cowl with chipped lip, exposed radial cylinders and exhausts.
front = (0,-2.426,-.013)
axis = (0,-1,0)
spindle(front,axis,[(0,.679),(.142,.747),(.599,.775),(.833,.724),(.929,.628),(.933,.567),(.849,.525)],
        red*.82,48,"Paint",False)
spindle(front,axis,[(.404,.773),(.443,.781),(.561,.78)],enamel*.849,48,"Paint",False)
spindle(front,axis,[(.829,.729),(.898,.673),(.939,.628),(.94,.567),(.838,.511)],steel,48,"Steel",False)
spindle(front,axis,[(.52,.581),(.71,.55)],black,40,"Matte")
for i in range(9):
    a = i*pi*2/9
    n = V((sin(a),0,cos(a)))
    pos = V((0,-3.213,-.013))
    spindle(pos,n,[(.122,.083),(.396,.088),(.406,.112),(.509,.116)],iron,8)
    for z in [.226,.258,.291,.326,.361,.42,.487]:
        spindle(pos,n,[(z,.108),(z+.014,.109)],steel*.732,8,"Steel",False)
    tube(pos+n*.133+V((0,-.091,0)),pos+n*.51+V((0,-.109,0)),.011,alloy,5)
for i in range(48):
    a = i*pi*2/48
    pt = V((sin(a)*.699,-3.291,-.011+cos(a)*.699))
    tube(pt,pt+V((sin(a)*.021,-.008,cos(a)*.021)),.011,alloy,5,"Steel",True)

# Ash streaks flow aft from the damaged radial engine.
for i in range(126):
    a = uniform(-pi,pi)
    d = uniform(.046,.37)
    p = uniform(-3.0,-2.70)
    w = uniform(.006,.047)
    def cowl_pt(angle,y):
        return (.78*sin(angle),y,-.013+.78*cos(angle))
    face([cowl_pt(a,p),cowl_pt(a+w,p+.006),cowl_pt(a+.5*w,p+d)],choose((red*.15,wine,soot,iron)))
spindle((0,-3.013,-.015),axis,[(0,.197),(.359,.204),(.521,.129),(.637,.094),(.705,.013)],iron,18)
for s in [-1,1]:
    frame = plane @ tform((0,-3.536,-.016),(0,.846+(s+1)*pi*.5,0))
    prev = None
    for z,w,y in [(.105,.052,0),(.296,.084,.007),(.489,.103,.011),(.736,.093,.032),
                  (.821,.085,.151),(.964,.064,.339),(1.103,.018,.431)]:
        if s<0 and z>.737:
            y = -.073
        pts = [(-w,y,.984*z),(0,y-.029,z),(w,y+.032,z),(0,y+.027,z)]
        if prev:
            bridge(prev,pts,amber if z>.89 else soot,"Paint")
        prev = pts
    frame = plane
    line([(s*.432,-2.624,-.456),(s*.517,-2.411,-.658),(s*.669,-2.211,-.733),
          (s*.83,-1.989,-.77)],.083,iron,10)
    line([(s*.599,-2.826,.383),(s*.701,-2.313,.236),(s*.721,-1.769,.424),
          (s*.754,-1.49,.327)],.016,wire,6)


def airfoil(u):
    return .5*(.2969*math.sqrt(u)-.126*u-.3516*u*u+.2843*u**3-.1029*u**4)


def snowcap(map_point, start, end, depth, segments):
    prev = None
    for i in range(segments+1):
        t = i/segments
        u = start+t*(end-start)
        d = min(t*8,(1-t)*7,1.0)
        span = uniform(.66,1.14)*d*depth
        pts = []
        for j in range(7):
            s = j/6
            q = .328 + (s-.5)*span
            pt = V(map_point(u,q))
            pt.z += .002 + sin(pi*s)*uniform(.012,.039)*d
            pts.append(pt)
        if prev:
            bridge(prev,pts,snow*uniform(.93,1),"Matte",True,False)
        prev = pts


def wing(s,lo,hi,detached=False):
    global frame
    if detached:
        frame = tform((1.771,.464,.362), (-.087,.015,-.276))
    def point(x,u,v=1):
        offset = max(0,x-5.803)
        tip = max(0,x-6.636)
        width = 1.96-.032*x-.157*offset-.44*tip
        y = -1.452+.017*x+.103*offset+.23*tip+width*u
        if detached:
            z = -.135+.115*max(0,2.516-x)
            y += .818
        else:
            z = .863+.031*x-.22*max(0,x-5.283)
            if s>0:
                z -= .219*max(0,x-1.624)
        z += .031*sin(u*pi) + v*(.017+airfoil(u)*width*.995) - .079*u
        return V((s*(x-lo if detached else x),y,z))
    chord = [0,.021,.066,.139,.217,.338,.46,.56,.676,.736,.759,.793,.917,1]
    xs = sorted(set([lo,hi]+[q*.217 for q in range(1,34) if lo<q*.217<hi]
                     +[q for q in [1.319,1.379,1.52,5.192,5.249,5.372,5.478,5.582,5.722,6.184,6.269,6.635] if lo<q<hi]))
    prev = []
    for x in xs:
        torn = (x == lo if detached else x == hi and s > 0)
        ring = []
        for v in [1,-1]:
            for u in chord[::v]:
                p = point(x,u,v)
                if torn:
                    p.x += uniform(-.184,.141)
                    p.z += uniform(-.102,.087)
                ring.append(p)
        if not prev and not torn:
            face(ring,navy)
        if prev:
            for i,p in enumerate(ring):
                u = chord[i] if i < len(chord) else chord[len(ring)-i-1]
                top = i < len(chord)
                col = red if x>6.269 or 5.722<x<6.184 or 1.378<x<=1.52 else navy if 5.372<x<=5.478 or .735<u<.74 else enamel
                if u<.05:
                    col = iron
                if torn or (detached and x-lo<.644):
                    col = col * uniform(.19,.815)
                if not top:
                    col = col * .812
                shade = col*uniform(.909,1.02)
                face([prev[i-1],prev[i],ring[i],ring[i-1]][::-s],shade,"Paint",True)
        prev = ring
    if not torn:
        face(prev,red)
    for u in [.077,.701,.76]:
        for v in [1,-1]:
            line([point(x,u,v) for x in xs],.007,iron,4)
    for x in xs[1:-1:3]:
        for v in [1,-1]:
            line([point(x,u,v) for u in chord[:-1]],.004,steel,4)
        for u in [.773,.844]:
            p = point(x,u,-1)
            tube(p,p-V((0,0,.066)),.019,steel,5)
        tube(point(x,.773,-1)-V((0,0,.059)),point(x,.844,-1)-V((0,0,.059)),.016,iron,5)
        for u in [.118,.259,.53,.836,.916]:
            p = point(x+.016,u,1)
            tube(p,p+V((0,0,.007)),.007,steel,5,"Steel",True)
    for i in range(int((hi-lo)*18)):
        x = uniform(lo+.041,hi-.046)
        u = uniform(.099,.943)
        v = 1 if detached or i%3 else -1
        def mark(a,b):
            return point(a,b,v)+V((0,0,.006*v))
        face([mark(x,u),mark(x+uniform(.009,.021),u),mark(x-.024,u-.051)], choose((iron,steel,alloy)))
    for i in range(int((hi-lo)*3)):
        x = uniform(lo+.047,hi-.053)
        u = uniform(.057,.606)
        snowcap(lambda k,q:point(k,q+u-.22),x-.044,min(hi,x+uniform(.12,.51)),uniform(.052,.201),6)
    snowcap(point,lo+.061,hi-.065,.526,max(8,int((hi-lo)*7)))
    if hi>6.75:
        p = point(hi,.365)
        tube(p,p+V((.067*s,0,0)),.051,red if s<0 else rgb("23786e"),10,"Glass",True)
    if s>0:
        x = lo if detached else hi
        sign = -1 if detached else 1
        for u in [.14,.465,.59,.83]:
            p = point(x,u,0)
            tube(p-V((.277*sign,0,0)),p+V((uniform(.241,.613)*sign,0,-.051)),.044,steel,7,"Steel",True)
        for i in range(8):
            p = point(x,uniform(.106,.77),0)
            length = uniform(.314,.884)
            line([p,p+V((.232*sign,0,0)),p+V((.273*sign,.036,-length*.61)),
                  p+V((.217*sign,uniform(-.109,.145),-length))],uniform(.004,.011),choose((iron,wire,red)))
    frame = plane


wing(-1,0,7.024)
wing(1,0,2.432)
wing(1,2.486,7.024,True)
for s in [-1,1]:
    for y in [-.98,.081]:
        a = (s*.605,-.984,-.417)
        b = (s*3.656,y,.876) if s<0 else (s*2.558,y-.633,-.72)
        line([a, b],.037,alloy,9)
        tube(a,V(a).lerp(V(b),.106),.05,iron,8)
    if s<0:
        for x in [2.102,2.631]:
            tube((-x,-.939,.123+max(0,x-2)*.442),(-x,-.947,.851),.027,alloy)
        line([(-2.088,-.485,.155),(-2.096,.126,.851)],.025,steel)
    tube((s*.219,-.601,.921),(s*.219,-.729,1.101),.018,iron)
    tube((s*.219,-.723,1.07),(s*.219,1.34,1.236),.006,black,5)

# Dorsal fin and tailplane. Cut metal channels define the control surfaces.
fin = [(3.594,.413),(4.05,.572),(4.267,.718),(4.56,1.386),(4.718,1.737),
       (4.878,1.827),(5.40,1.818),(5.636,1.746),(5.781,1.55),(5.863,1.183),
       (5.857,.134),(5.697,-.013),(5.053,.063),(4.937,.38)]
sections = []
for s in [-1,1]:
    profile = [(s*.059,y,z) for y,z in fin]
    face(profile[::s],red)
    sections.append(profile)
    for t,col in [(0,enamel),(.26,navy)]:
        face([(s*.062,4.538-t*.38,1.293-t),(s*.062,5.822,1.069-t),(s*.062,5.845,.932-t),
              (s*.062,4.476-t*.36,1.143-t)],col)
    line([(s*.066,5.411,1.816),(s*.066,5.302,.649),(s*.066,5.29,.307)],.012,wine)
    for j in range(5):
        y = 5.253-j*.026
        z = 1.392+j*.047
        face([(s*.068,y-.19+j*.044,z),(s*.068,y+.163-j*.032,z),
              (s*.068,y+.142-j*.032,z+.029),(s*.068,y-.159+j*.045,z+.029)],enamel)
    if s == 1:
        line([(0,4.823,1.81),(0,5.478,1.812)],.047,snow,6,"Matte")
    loop_pts = [(s*x,y,.316) for x,y in [(.014,4.168),(.596,4.283),(1.986,4.675),(2.103,4.793),
                (2.117,5.048),(2.022,5.587),(1.918,5.653),(.013,5.655)]]
    low = [(x,y,z-.108) for x,y,z in loop_pts]
    bridge(loop_pts,low,red)
    face(loop_pts,enamel)
    face(low,red)
    for x,w,col in [(1.43,.114,red),(1.681,.262,red)]:
        face([(s*x,4.679,.328),(s*(x+w),4.721,.328),(s*(x+w),5.621,.328),(s*x,5.635,.328)],col)
    tube((.102*s,5.239,.318),(2.037*s,5.239,.318),.012,iron)
    tube((.174*s,4.506,.081),(1.648*s,4.987,.266),.022,alloy)
    tube((.175*s,4.739,.688),(1.316*s,4.974,.318),.011,steel)
    snowcap(lambda x,u:V((s*x,4.334+x*.172+u,.317)),.29,1.66,.475,14)

bridge(sections[0],sections[1],red)
spindle((0,4.891,1.821),(0,0,1),[(0,.051),(.096,.057),(.114,.034)],red,12,"Glass")
line([(.012,.224,1.035),(.012,4.847,1.794)],.005,black,4)
tube((0,4.567,.18),(0,4.881,-.279),.047,iron)
spindle((0,4.979,-.299),(1,0,0),[(-.075,.118),(-.039,.182),(.042,.182),(.075,.118)],rubber,14,"Matte")
spindle((0,4.979,-.299),(1,0,0),[(-.081,.096),(.081,.096)],alloy,14)

# Folding main gear, wheel hubs and dangling hydraulic lines.
frame = Matrix.Identity(4)
for s in [-1,1]:
    mount = plane @ V((s*.414,-1.534,-.472))
    center = V((s*1.405,-1.368 if s<0 else -.836,.298))
    direction = V((s*.497,.248,.862)).normalized()
    tube(mount,center,.077,iron,9)
    tube(mount,mount.lerp(center,.484),.102,alloy,9)
    tube(center,plane @ V((s*.511,-.545,-.426)),.039,iron,9)
    spindle(center,direction,[(-.143,.22),(-.126,.325),(-.095,.385),(-.054,.404),(.055,.404),(.104,.377),(.141,.256)],
            rubber,26,"Matte")
    for k in [-.081,.009,.081]:
        spindle(center,direction,[(k-.008,.405),(k+.004,.405)],black,26,"Matte",False)
    spindle(center,direction,[(-.15,.203),(.151,.203),(.176,.11)],steel,16)
    spindle(center,direction,[(.154,.066),(.204,.061)],iron,12)
    line([mount, mount.lerp(center,.43)+V((0,-.122,-.179)),center+direction*.199],.012,rubber,5)
    for j in range(9):
        a = 2*j*pi/9
        p = center+direction*.156+direction.orthogonal().normalized()*.116*cos(a)+direction.cross(direction.orthogonal()).normalized()*.116*sin(a)
        tube(p,p+direction*.025,.022,iron,6,"Steel",True)

# Ice-scattered cowl fragments and bent channel spars.
for i in range(104):
    theta = uniform(-pi,pi)
    d = uniform(1.331,3.573)
    x,y = d*cos(theta),-2.654+d*sin(theta)
    if x<-.4 and y>-1.573:
        continue
    frame = tform((x,y,.013), (0,0,uniform(0,pi*2)))
    scale = uniform(.032,.241)**1.163
    co = choose((red,red,iron,alloy,window,navy,black))
    face([(0,-scale,.012),(scale*.863,-scale*.332,0),(.037,.244*scale,.029),
          (-.72*scale,.46*scale,.023)],co)
    face([(0,-scale,.012),(-.72*scale,.46*scale,.023),(-.862*scale,.156*scale,.426*scale)],co)
for i in range(19):
    frame = tform((uniform(2.244,4.278),uniform(-3.2,1.461),.029), (0,.119,uniform(0,pi*2)))
    if i%4:
        box((0,0,0),(uniform(.27,1.073),.056,.049),choose((steel,iron,alloy)))
    else:
        face([(-.255,-.307,.042),(.146,-.502,.124),(.214,.289,.082),(-.138,.207,.051)],red)
        face([(-.255,-.307,.042),(-.138,.207,.051),(-.31,.128,.208),(-.419,-.257,.171)],enamel)
frame = Matrix.Identity(4)
wreck = finish("wreck")
for ob in wreck:
    ob.hide_render = options.case
    ob.hide_set(options.case)

# Optional studio preview. The exported models contain no backdrop, cameras or light sources.
if options.preview:
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.008))
    ground = bpy.context.object
    mat = bpy.data.materials.new("Ice")
    mat.use_nodes=True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(.441,.569,.654,1)
    ground.data.materials.append(mat)
    bpy.ops.object.light_add(type='SUN',location=(6,-7,10))
    key = bpy.context.object
    key.rotation_euler = (V((0,0,0))-key.location).to_track_quat('-Z','Y').to_euler()
    key.data.energy=3.4
    key.data.color=(1,.853,.684)
    key.data.angle=.108
    scene.world=bpy.data.worlds.new("Snow sky")
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.67,.813,1,1)
    bpy.ops.object.camera_add(location=options.camera)
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (V((0,0,1.4 if not options.case else .143))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.lens=40
    scene.render.engine="CYCLES"
    scene.cycles.samples=4
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1280
    scene.render.resolution_y=800
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"
    scene.render.filepath=options.preview
    bpy.ops.render.render(write_still=True)
    for obj in [ground,key,scene.camera]:
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"assets"/"blender"/"Wreck.blend"), compress=True)
