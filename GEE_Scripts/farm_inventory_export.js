// Run in GEE, then Tasks > Run. Exports Farm_Inventory.csv with areas.
var project = 'projects/shepherd-assg-02/assets/';
var ids = ['FARM_1_MTWIBA', 'FARM_2_DAKAWA', 'FARM_2_MTWIBA', 'FARM_1_MKINDO', 'FARM_1_DAKAWA',
'FARM_2_MKINDO'];

var inventory = ee.FeatureCollection(ids.map(function(id) {
  var g = ee.FeatureCollection(project + id).geometry();
  var m2 = g.area(1);                       // geodesic area
  var c = g.centroid(1).coordinates();
  return ee.Feature(null, {Farm_ID: id, Ward: id.split('_')[0], District: 'Kilosa',
    longitude: c.get(0), latitude: c.get(1), area_m2: m2,
    area_ha: m2.divide(10000), area_acres: m2.divide(4046.856),
    meets_5_acres: ee.Algorithms.If(m2.divide(4046.856).gte(5), 'YES', 'NO')});
}));
print(inventory);
Export.table.toDrive({collection: inventory, description: 'Farm_Inventory',
  folder: 'AGE418_Indices', fileFormat: 'CSV',
  selectors: ['Farm_ID','Ward','District','longitude','latitude','area_m2',
              'area_ha','area_acres','meets_5_acres']});
