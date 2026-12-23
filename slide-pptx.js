/* Native, editable OOXML PowerPoint export. No external package or backend required. */
(() => {
  'use strict';
  const enc=new TextEncoder();
  const xml=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const plain=s=>String(s??'').replace(/\[\/?B\]/gi,'');
  const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const a='http://schemas.openxmlformats.org/drawingml/2006/main',p='http://schemas.openxmlformats.org/presentationml/2006/main',r='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relNs='http://schemas.openxmlformats.org/package/2006/relationships';
  const W=12192000,H=6858000;
  const emu=n=>Math.round(n*914400);
  const relations=items=>header+'<Relationships xmlns="'+relNs+'">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+r+'/'+type+'" Target="'+xml(target)+'"/>').join('')+'</Relationships>';
  const cNv= (id,name,desc='')=>'<p:cNvPr id="'+id+'" name="'+xml(name)+'"'+(desc?' descr="'+xml(desc)+'"':'')+'/>';
  const coords=(x,y,w,h)=>'<a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm>';
  const solid=color=>'<a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill>';
  const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  function runs(value,size,color,forceBold=false){
    const parts=String(value??'').split(/(\[B\]|\[\/B\])/gi);let bold=forceBold;
    return parts.map(part=>{
      if(/^\[B\]$/i.test(part)){bold=true;return '';}
      if(/^\[\/B\]$/i.test(part)){bold=forceBold;return '';}
      return part?'<a:r><a:rPr lang="en-US" sz="'+Math.round(size*100)+'" b="'+(bold?1:0)+'">'+solid(color)+'<a:latin typeface="Arial"/></a:rPr><a:t xml:space="preserve">'+xml(part)+'</a:t></a:r>':'';
    }).join('');
  }
  function paragraph(value,size,color,bullet=false,accent=color,bold=false){
    return '<a:p><a:pPr '+(bullet?'marL="342900" indent="-228600"':'')+'><a:lnSpc><a:spcPct val="110000"/></a:lnSpc><a:spcAft><a:spcPts val="700"/></a:spcAft>'+(bullet?'<a:buClr><a:srgbClr val="'+accent+'"/></a:buClr><a:buChar char="•"/>':'<a:buNone/>')+'</a:pPr>'+runs(value,size,color,bold)+'<a:endParaRPr lang="en-US" sz="'+Math.round(size*100)+'"/></a:p>';
  }
  function textShape(id,name,x,y,w,h,paragraphs,placeholder=''){
    return '<p:sp><p:nvSpPr>'+cNv(id,name)+'<p:cNvSpPr txBox="1"/><p:nvPr>'+placeholder+'</p:nvPr></p:nvSpPr><p:spPr>'+coords(x,y,w,h)+'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:spAutoFit/></a:bodyPr><a:lstStyle/>'+paragraphs+'</p:txBody></p:sp>';
  }
  function rectangle(id,x,y,w,h,color){
    return '<p:sp><p:nvSpPr>'+cNv(id,'Theme accent')+'<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>'+coords(x,y,w,h)+'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'+solid(color)+'<a:ln><a:noFill/></a:ln></p:spPr></p:sp>';
  }
  function picture(id,x,y,w,h,rel,desc){
    return '<p:pic><p:nvPicPr>'+cNv(id,'Slide image',desc)+'<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="'+rel+'"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+coords(x,y,w,h)+'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  }
  const ns='xmlns:p="'+p+'" xmlns:a="'+a+'" xmlns:r="'+r+'"';
  const clrMap='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
  function themePart(t){
    const colors={dk1:'000000',lt1:'FFFFFF',dk2:t.ink,lt2:t.bg,accent1:t.accent,accent2:'64748B',accent3:'15803D',accent4:'B91C1C',accent5:'7C3AED',accent6:'0891B2',hlink:'0563C1',folHlink:'954F72'};
    const fontFamilies='<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
    const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    return header+'<a:theme xmlns:a="'+a+'" name="Presentation theme"><a:themeElements><a:clrScheme name="Presentation">'+Object.entries(colors).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join('')+'</a:clrScheme><a:fontScheme name="Arial"><a:majorFont>'+fontFamilies+'</a:majorFont><a:minorFont>'+fontFamilies+'</a:minorFont></a:fontScheme><a:fmtScheme name="Standard"><a:fillStyleLst>'+fill.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+[9525,25400,38100].map(w=>'<a:ln w="'+w+'" cap="flat" cmpd="sng" algn="ctr">'+fill+'<a:prstDash val="solid"/></a:ln>').join('')+'</a:lnStyleLst><a:effectStyleLst>'+('<a:effectStyle><a:effectLst/></a:effectStyle>').repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+fill.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  }
  const master=header+'<p:sldMaster '+ns+'><p:cSld><p:spTree>'+group+'</p:spTree></p:cSld>'+clrMap+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>';
  const layout=header+'<p:sldLayout '+ns+' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>'+group+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  const notesMaster=header+'<p:notesMaster '+ns+'><p:cSld><p:spTree>'+group+'</p:spTree></p:cSld>'+clrMap+'<p:notesStyle/></p:notesMaster>';
  const transitions={fade:'<p:fade/>',slide:'<p:push dir="l"/>',zoom:'<p:zoom dir="in"/>',concave:'<p:fade/>',convex:'<p:fade/>'};
  function slidePart(s,t,media){
    const image=media&&s.layout!=='text',titleOnly=s.layout==='title';
    const titleSize=Math.max(20,Math.min(36,Math.floor(1800/Math.max(45,plain(s.title).length))));
    const textWidth=image?7.05:12.03,bulletX=image&&s.layout==='left'?5.55:.65;
    const max=s.bullets.reduce((n,b)=>n+Math.max(1,Math.ceil(plain(b).length/(image?47:86))),0);
    const bodySize=Math.max(12,Math.min(25,Math.floor(125/Math.max(5,max))));
    let shapes=rectangle(2,0,0,13.333,.14,t.accent)+textShape(3,'Slide title',.65,.55,12.03,1.35,paragraph(s.title,titleSize,t.ink,false,t.accent,true),'<p:ph type="title"/>');
    if(!titleOnly)shapes+=textShape(4,'Key points',bulletX,2.0,textWidth,4.8,(s.bullets.length?s.bullets:['']).map(b=>paragraph(b,bodySize,t.bullet,true,t.accent)).join(''));
    if(image){
      const frame=titleOnly?{x:.65,y:1.95,w:12.03,h:4.95}:{x:s.layout==='left'?.65:8,y:2.0,w:4.7,h:4.8};
      const aspect=media.width&&media.height?media.width/media.height:16/9;
      const w=Math.min(frame.w,frame.h*aspect),h=w/aspect;
      shapes+=picture(5,frame.x+(frame.w-w)/2,frame.y+(frame.h-h)/2,w,h,'rId2',s.decorative?'':s.altText||'');
    }
    return header+'<p:sld '+ns+'><p:cSld name="'+xml(plain(s.title))+'"><p:bg><p:bgPr>'+solid(t.bg)+'<a:effectLst/></p:bgPr></p:bg><p:spTree>'+group+shapes+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>'+(transitions[s.transition]?'<p:transition spd="med">'+transitions[s.transition]+'</p:transition>':'')+'</p:sld>';
  }
  function notesPart(s){
    return header+'<p:notes '+ns+'><p:cSld><p:spTree>'+group+textShape(2,'Speaker notes',.6,1.0,6.3,8.0,String(s.notes||'').split('\n').map(n=>paragraph(n,14,'000000')).join(''),'<p:ph type="body" idx="1"/>')+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
  }
  function imageDimensions(bytes,ext){
    if(ext==='png'&&bytes.length>=24){const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);return {width:d.getUint32(16),height:d.getUint32(20)};}
    if(ext==='jpeg'){let i=2;while(i+9<bytes.length){if(bytes[i]!==255){i++;continue;}const marker=bytes[i+1],len=(bytes[i+2]<<8)|bytes[i+3];if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker))return {height:(bytes[i+5]<<8)|bytes[i+6],width:(bytes[i+7]<<8)|bytes[i+8]};if(!len)break;i+=2+len;}}
    return {width:16,height:9};
  }
  async function readImage(source,index){
    let bytes;
    try{
      if(/^data:image\/(png|jpeg);base64,/i.test(source))bytes=Uint8Array.from(atob(source.split(',')[1]),c=>c.charCodeAt(0));
      else if(/^https?:\/\//i.test(source)){const response=await fetch(source,{credentials:'omit',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Image unavailable');bytes=new Uint8Array(await response.arrayBuffer());}
      else throw Error('Invalid image');
    }catch(_){throw Error('Slide '+index+' image could not be embedded. Upload a PNG or JPEG instead, then retry.');}
    const ext=bytes[0]===137&&bytes[1]===80?'png':bytes[0]===255&&bytes[1]===216?'jpeg':null;
    if(!ext)throw Error('Slide '+index+' requires a PNG or JPEG image for export.');
    return {bytes,ext,...imageDimensions(bytes,ext)};
  }
  // ZIP stored entries with CRC32; OOXML files do not require compression.
  const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=(n&1)?(0xEDB88320^(n>>>1)):(n>>>1);return n>>>0;});
  function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
  function zip(files){
    let offset=0,centralSize=0;const chunks=[],central=[];
    for(const [name,content] of files){
      const nameBytes=enc.encode(name),data=typeof content==='string'?enc.encode(content):content,crc=crc32(data);
      const local=new Uint8Array(30+nameBytes.length),l=new DataView(local.buffer);
      l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,nameBytes.length,true);local.set(nameBytes,30);
      const cd=new Uint8Array(46+nameBytes.length),v=new DataView(cd.buffer);
      v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x0800,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,nameBytes.length,true);v.setUint32(42,offset,true);cd.set(nameBytes,46);
      chunks.push(local,data);central.push(cd);offset+=local.length+data.length;centralSize+=cd.length;
    }
    const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
    const output=new Uint8Array(offset+centralSize+22);let pos=0;for(const c of [...chunks,...central,end]){output.set(c,pos);pos+=c.length;}return output;
  }
  async function build({title,theme,slides}){
    if(!slides.length)throw Error('Create at least one slide.');
    const files=[],put=(name,body)=>files.push([name,body]),overrides=[];
    const part=(name,type,body)=>{put(name,body);overrides.push('<Override PartName="/'+name+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/>');};
    const presRels=[['rId1','slideMaster','slideMasters/slideMaster1.xml'],['rId2','notesMaster','notesMasters/notesMaster1.xml']];
    slides.forEach((_,i)=>presRels.push(['rId'+(i+3),'slide','slides/slide'+(i+1)+'.xml']));
    part('ppt/presentation.xml','presentationml.presentation.main',header+'<p:presentation '+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>'+slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+3)+'"/>').join('')+'</p:sldIdLst><p:sldSz cx="'+W+'" cy="'+H+'" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    put('ppt/_rels/presentation.xml.rels',relations(presRels));
    part('ppt/slideMasters/slideMaster1.xml','presentationml.slideMaster',master);
    put('ppt/slideMasters/_rels/slideMaster1.xml.rels',relations([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']]));
    part('ppt/slideLayouts/slideLayout1.xml','presentationml.slideLayout',layout);
    put('ppt/slideLayouts/_rels/slideLayout1.xml.rels',relations([['rId1','slideMaster','../slideMasters/slideMaster1.xml']]));
    part('ppt/notesMasters/notesMaster1.xml','presentationml.notesMaster',notesMaster);
    put('ppt/notesMasters/_rels/notesMaster1.xml.rels',relations([['rId1','theme','../theme/theme1.xml']]));
    part('ppt/theme/theme1.xml','theme',themePart(theme));
    for(let i=0;i<slides.length;i++){
      const n=i+1,slide=slides[i],media=slide.image_url&&slide.layout!=='text'?await readImage(slide.image_url,n):null;
      const rels=[['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId3','notesSlide','../notesSlides/notesSlide'+n+'.xml']];
      if(media){put('ppt/media/image'+n+'.'+media.ext,media.bytes);rels.push(['rId2','image','../media/image'+n+'.'+media.ext]);}
      part('ppt/slides/slide'+n+'.xml','presentationml.slide',slidePart(slide,theme,media));
      put('ppt/slides/_rels/slide'+n+'.xml.rels',relations(rels));
      part('ppt/notesSlides/notesSlide'+n+'.xml','presentationml.notesSlide',notesPart(slide));
      put('ppt/notesSlides/_rels/notesSlide'+n+'.xml.rels',relations([['rId1','notesMaster','../notesMasters/notesMaster1.xml'],['rId2','slide','../slides/slide'+n+'.xml']]));
    }
    // Package-level relationship for Core Properties uses the package namespace.
    put('_rels/.rels',header+'<Relationships xmlns="'+relNs+'"><Relationship Id="rId1" Type="'+r+'/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="'+r+'/extended-properties" Target="docProps/app.xml"/></Relationships>');
    put('docProps/core.xml',header+'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+xml(title)+'</dc:title><dc:creator>Creator Area</dc:creator></cp:coreProperties>');
    put('docProps/app.xml',header+'<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Creator Area</Application><Slides>'+slides.length+'</Slides></Properties>');
    overrides.push('<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>','<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>');
    put('[Content_Types].xml',header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'+overrides.join('')+'</Types>');
    return zip(files);
  }
  globalThis.SlidePptx={build};
})();
