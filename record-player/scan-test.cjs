const os=require('os'),path=require('path'),fs=require('fs');const {Library}=require('./app/library');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rp-'));
(async()=>{const l=new Library(dir,b=>b);l.addFolder(process.argv[2]);const t=Date.now();const r=await l.scan();console.log(r,(Date.now()-t)/1000+'s');const v=l.view();
console.log('songs',v.songs.length,'records',v.albums.length,'albums',v.albums.filter(a=>a.songs.length>3).length,'singles',v.albums.filter(a=>a.songs.length<=3).length,'with cover',v.albums.filter(a=>a.c).length,'no length',v.songs.filter(s=>!s.len).length,'unknown artist',v.songs.filter(s=>/unknown/i.test(s.artist)).length);
console.log(v.albums.sort((a,b)=>b.songs.length-a.songs.length).slice(0,12).map(a=>a.name+' / '+a.artist+' '+a.songs.length));
console.log(v.songs.filter((s,i)=>i%170===0).map(s=>[s.title,s.artist,s.n,s.y,s.len].join(' | ')));const t2=Date.now();console.log(await l.scan(),Date.now()-t2+'ms again')})()
