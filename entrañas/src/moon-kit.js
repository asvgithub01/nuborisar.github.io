// Kit medieval del autor. Coordenadas de Ojos de Luna: d crece hacia -Z.
// Agrupar las piezas (clavijas, patas, aros...) antes de repetir los muebles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { A } from './assets.js';

export function moonKit(W){
  const models=new Map(), batches=new Map(), zones=[];
  function prepare(id){
    const src=A.glb['luna-'+id].scene.clone(), parts=new Map();
    src.updateMatrixWorld(true);
    src.traverse(o=>{
      if(!o.isMesh)return;
      const m=o.material;
      if(!parts.has(m))parts.set(m,[]);
      const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      g.deleteAttribute('tangent');
      parts.get(m).push(g.applyMatrix4(o.matrixWorld));
    });
    const data=[];
    for(const [m,partsOfMaterial] of parts){
      const geo=mergeGeometries(partsOfMaterial);
      data.push({geo,m,glass:m.emissive.r>0});
    }
    models.set(id,data);
    return data;
  }
  const place=(id,x,y,d,s,yaw=0)=>{
    const obj=new THREE.Object3D();
    obj.position.set(x,y,-d);obj.rotation.y=yaw;
    if(Array.isArray(s))obj.scale.set(...s);else obj.scale.setScalar(s);
    obj.updateMatrix();
    for(const {geo,m,glass} of models.get(id)||prepare(id)){
      const material=glass?W.powerAt(d).material:m;
      const key=geo.id+':'+material.id;
      if(!batches.has(key))batches.set(key,{geo,material,id,items:[]});
      batches.get(key).items.push({matrix:obj.matrix});
    }
  };
  function finish(){
    for(const {geo,material,items,id} of batches.values()){
      const mesh=new THREE.InstancedMesh(geo,material,items.length);
      mesh.name='luna-'+id;mesh.receiveShadow=true;
      items.forEach((v,i)=>mesh.setMatrixAt(i,v.matrix));
      W.root.add(mesh);
      // Los lotes abarcan todo el canal. La esfera del lote no basta para
      // descartar, por ejemplo, la vajilla de una fachada a nuestra espalda.
      mesh.frustumCulled=false;
      geo.computeBoundingSphere();
      for(const item of items)item.sphere=geo.boundingSphere.clone().applyMatrix4(item.matrix);
      zones.push({mesh,items,visible:[],range:id==='plato'||id==='cuenco'?18:id==='farol'?52:35});
    }
    const frustum=new THREE.Frustum(),vp=new THREE.Matrix4();
    return camera=>{
      if(!camera)return; // el catálogo usa varias cámaras sobre el mundo completo
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const {mesh,items,visible,range} of zones){
        let n=0,dirty=false;
        for(const item of items){
          if(item.sphere.distanceToPoint(camera.position)>range || !frustum.intersectsSphere(item.sphere))continue;
          if(visible[n]!==item){
            visible[n]=item;
            mesh.setMatrixAt(n,item.matrix);dirty=true;
          }
          n++;
        }
        mesh.count=n;mesh.visible=n>0;
        if(dirty)mesh.instanceMatrix.needsUpdate=true;
      }
    };
  }
  return {place,finish};
}

// Pequeños grupos contra las fachadas; no iluminar ni tapar las ventanas.
// Las colisiones se añaden después de generar los escombros y las rutas quedan libres.
export function households(W,put){
  const shelf=(x,d)=>{
    put('estante',x,0,d,2.38);
    W.solid(x,d,1.32,.56,1.53);
    for(const [u,level,v] of [[-.36,0,0],[.12,0,.06],[.35,1,0],[-.34,2,-.04]]){
      put('cuenco',x+u,[.249,.763,1.368][level],d+v,1.87+level*.12,u*2);
    }
    for(let i=0;i<3;i++)put('plato',x-.24,.763+i*.018,d-.012,2.1,i*.53);
    put('plato',x+.27,1.368,d,2.22);
  };
  shelf(12.96,33.52);
  shelf(-13.95,48.91);
  for(const [x,d] of [[9.13,33.52],[5.85,40.5],[-8.75,57.8]]){
    put('banco',x,0,d,1.93);
    W.solid(x,d,1.27,.39,.51);
  }
  for(const [x,d] of [[8.39,40.47],[-13.73,57.76]]){
    put('mesa',x,0,d,[1.15,1.52,1.37]);
    W.solid(x,d,.94,.58,.67);
    put('cuenco',x+.19,.669,d,2.05);
    put('plato',x-.21,.669,d-.04,2.05);
  }
}
