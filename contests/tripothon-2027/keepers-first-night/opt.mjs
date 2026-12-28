import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {dedup,prune,weld,textureCompress,meshopt,getBounds} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';import sharp from 'sharp';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
for(const n of ['lighthouse','keeper','lamp','boat','rock','oilcan','gull']){const d=await io.read(`../${n}.glb`);
await d.transform(dedup(),prune(),weld(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:82}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
const b=getBounds(d.getRoot().listScenes()[0]);await io.write(`public/m/${n}.glb`,d);
console.log(n,b.min.map(x=>x.toFixed(2)),b.max.map(x=>x.toFixed(2)),d.getRoot().listTextures().length,d.getRoot().listMaterials().map(m=>m.getMetallicFactor()+'/'+m.getRoughnessFactor()))}
