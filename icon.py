import struct,io
from PIL import Image,ImageDraw
S=1024;im=Image.new("RGBA",(S,S),(0,0,0,0));d=ImageDraw.Draw(im)
d.rounded_rectangle((0,0,S-1,S-1),200,fill="#1e1a3b")
c=["#6a2c8c","#b83280","#f0653f","#b83280","#f0653f","#ffab3d","#2f2a66","#ffab3d","#ffe9a3"]
for i,x in enumerate(c):
    a=130+(i%3)*262;b=130+(i//3)*262;d.rounded_rectangle((a,b,a+238,b+238),44,fill=x)
d.ellipse((130+59,654+59,130+179,654+179),fill="#86e5ff")
im.resize((256,256),Image.LANCZOS).save("ui/icon.png")
for n in (192,512): im.resize((n,n),Image.LANCZOS).save(f"ui/icon-{n}.png",optimize=True)
mk=Image.new("RGB",(512,512),"#1e1a3b");s=im.resize((380,380),Image.LANCZOS);mk.paste(s,(66,66),s);mk.save("ui/icon-mask.png",optimize=True)
imgs=[]
for s in (16,24,32,48,64,256):
    b=io.BytesIO();im.resize((s,s),Image.LANCZOS).save(b,"PNG");imgs.append((s,b.getvalue()))
grp=struct.pack("<HHH",0,1,len(imgs))+b"".join(struct.pack("<BBBBHHIH",s%256,s%256,0,0,1,32,len(b),i+1) for i,(s,b) in enumerate(imgs))
# resource tree: type -> name -> lang -> data
tree=[(3,[(i+1,b) for i,(s,b) in enumerate(imgs)]),(14,[(1,grp)])]
n=len(imgs)+1
o1=16+8*2;o2=o1+sum(16+8*len(e) for _,e in tree);o3=o2+24*n;o4=o3+16*n
hdr=lambda k:struct.pack("<IIHHHH",0,0,0,0,0,k)
root=hdr(2);l1=b"";l2=b"";l3=b"";raw=b"";rel=[];p=o1;i=0
for t,e in tree:
    root+=struct.pack("<II",t,p|0x80000000);l1+=hdr(len(e))
    for nm,b in e:
        l1+=struct.pack("<II",nm,(o2+24*i)|0x80000000);l2+=hdr(1)+struct.pack("<II",0x409,o3+16*i)
        rel.append(o3+16*i);l3+=struct.pack("<IIII",o4+len(raw),len(b),0,0);raw+=b+b"\0"*(-len(b)%8);i+=1
    p+=16+8*len(e)
sec=root+l1+l2+l3+raw
rp=60+len(sec);sy=rp+10*len(rel)
out=struct.pack("<HHIIIHH",0x8664,1,0,sy,1,0,0)+struct.pack("<8sIIIIIIHHI",b".rsrc",0,0,len(sec),60,rp,0,len(rel),0,0x40000040)+sec
out+=b"".join(struct.pack("<IIH",r,0,3) for r in rel)+struct.pack("<8sIhHBB",b".rsrc",0,1,0,3,0)+struct.pack("<I",4)
open("icon_windows_amd64.syso","wb").write(out)
