import {feature} from 'topojson-client'; import fs from 'fs'
const t=JSON.parse(fs.readFileSync('node_modules/world-atlas/land-10m.json')); const f=feature(t,t.objects.land)
const polys=[]; for(const g of (f.features??[f])) for(const p of g.geometry.type==='Polygon'?[g.geometry.coordinates]:g.geometry.coordinates) polys.push(p)
fs.writeFileSync('land.json',JSON.stringify(polys)); console.log(polys.length)
