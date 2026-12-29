
/***************************************************************
 AGE 418 PRACTICAL ASSIGNMENT 2
 FARM-LEVEL ASSESSMENT OF SEASONAL CROPPING SYSTEMS
 AND VEGETATION PERFORMANCE IN MOROGORO REGION, TANZANIA

 STUDY AREA MAP

 District: MVOMERO
 Region: MOROGORO

 FARM ASSETS:
 1. FARM_1_MTWIBA
 2. FARM_2_DAKAWA
 3. FARM_2_MTWIBA
 4. FARM_1_MKINDO
 5. FARM_1_DAKAWA___
 6. FARM_2_MKINDO

 WARD ASSET:
 tz_wards_2022_gee

***************************************************************/


// =============================================================
// STEP 1: ASSET PATHS
// =============================================================

// REPLACE YOUR_PROJECT_ID WITH YOUR ACTUAL GEE PROJECT ID.

var assetRoot = 'projects/shepherd-assg-02/assets/';

// Farm assets
var farm1 = ee.FeatureCollection(assetRoot + 'FARM_1_MTWIBA');
var farm2 = ee.FeatureCollection(assetRoot + 'FARM_2_DAKAWA');
var farm3 = ee.FeatureCollection(assetRoot + 'FARM_2_MTWIBA');
var farm4 = ee.FeatureCollection(assetRoot + 'FARM_1_MKINDO');
var farm5 = ee.FeatureCollection(assetRoot + 'FARM_1_DAKAWA');
var farm6 = ee.FeatureCollection(assetRoot + 'FARM_2_MKINDO');

// Tanzania ward boundaries
var wards = ee.FeatureCollection(
  assetRoot + 'tz_wards_2022_gee'
);


// =============================================================
// STEP 2: ASSIGN FARM IDENTIFICATION
// =============================================================

farm1 = farm1.map(function(feature) {
  return feature.set({
    'Farm_ID': 'F01',
    'Farm_Name': 'FARM 1 MTWIBA'
  });
});

farm2 = farm2.map(function(feature) {
  return feature.set({
    'Farm_ID': 'F02',
    'Farm_Name': 'FARM 2 DAKAWA'
  });
});

farm3 = farm3.map(function(feature) {
  return feature.set({
    'Farm_ID': 'F03',
    'Farm_Name': 'FARM 2 MTWIBA'
  });
});

farm4 = farm4.map(function(feature) {
  return feature.set({
    'Farm_ID': 'F04',
    'Farm_Name': 'FARM 1 MKINDO'
  });
});

farm5 = farm5.map(function(feature) {
  return feature.set({
    'Farm_ID': 'F05',
    'Farm_Name': 'FARM 1 DAKAWA'
  });
});

farm6 = farm6.map(function(feature) {
  return feature.set({
    'Farm_ID': 'F06',
    'Farm_Name': 'FARM 2 MKINDO'
  });
});


// =============================================================
// STEP 3: MERGE THE SIX FARM ASSETS
// =============================================================

var farms = farm1
  .merge(farm2)
  .merge(farm3)
  .merge(farm4)
  .merge(farm5)
  .merge(farm6);

print('======================================');
print('FARM INVENTORY');
print('======================================');

print('Total farm features:', farms.size());
print('Farm boundaries:', farms);


// =============================================================
// STEP 4: LOAD MOROGORO REGION
// =============================================================

// FAO GAUL 2025 LEVEL 1
// GAUL1_NAME represents the region name.

var admin1 = ee.FeatureCollection(
  'FAO/GAUL/2025/level1'
);

var morogoro = admin1.filter(
  ee.Filter.eq('GAUL1_NAME', 'Morogoro')
);

print('======================================');
print('REGIONAL BOUNDARY CHECK');
print('======================================');

print('Morogoro region count:', morogoro.size());


// =============================================================
// STEP 5: LOAD MVOMERO DISTRICT
// =============================================================

// FAO GAUL 2025 LEVEL 2
// GAUL2_NAME represents the district name.

var admin2 = ee.FeatureCollection(
  'FAO/GAUL/2025/level2'
);

var morogoroDistricts = admin2.filter(
  ee.Filter.eq('GAUL1_NAME', 'Morogoro')
);

var mvomero = morogoroDistricts.filter(
  ee.Filter.eq('GAUL2_NAME', 'Mvomero')
);

print('======================================');
print('DISTRICT BOUNDARY CHECK');
print('======================================');

print(
  'Districts in Morogoro:',
  morogoroDistricts.aggregate_array('GAUL2_NAME').distinct().sort()
);

print('Mvomero district count:', mvomero.size());
print('Mvomero district boundary:', mvomero);


// =============================================================
// STEP 6: CHECK DISTRICT GEOMETRY
// =============================================================

var districtGeometry = mvomero.geometry();

print('District geometry:', districtGeometry);


// =============================================================
// STEP 7: SELECT WARDS WITHIN MVOMERO DISTRICT
// =============================================================

// Select all ward polygons intersecting Mvomero.

var mvomeroWards = wards.filterBounds(
  districtGeometry
);

print('======================================');
print('WARD BOUNDARY INFORMATION');
print('======================================');

print('Ward dataset property names:',
      wards.first().propertyNames());

print('Number of wards in Mvomero:',
      mvomeroWards.size());

print('Mvomero ward boundaries:',
      mvomeroWards);


// =============================================================
// STEP 8: IDENTIFY WARDS CONTAINING SELECTED FARMS
// =============================================================

var farmWards = mvomeroWards.filterBounds(
  farms.geometry()
);

print('======================================');
print('SELECTED FARM WARDS');
print('======================================');

print('Number of wards containing farms:',
      farmWards.size());

print('Selected farm wards:',
      farmWards);


// =============================================================
// STEP 9: CHECK FARM LOCATIONS
// =============================================================

// Identify farm features that intersect the selected district.

var farmsInDistrict = farms.filterBounds(
  districtGeometry
);

print('======================================');
print('FARM LOCATION VERIFICATION');
print('======================================');

print('Farm features uploaded:', farms.size());

print('Farm features intersecting Mvomero:',
      farmsInDistrict.size());

print('Farm features outside Mvomero:',
      farms.size().subtract(farmsInDistrict.size()));


// =============================================================
// STEP 10: CALCULATE FARM AREAS
// =============================================================

var farmInventory = farms.map(function(feature) {

  var areaSquareMetres = feature.geometry().area(1);

  var areaHectares = areaSquareMetres.divide(10000);

  var areaAcres = areaSquareMetres.divide(4046.856);

  return feature.set({
    'Area_ha': areaHectares,
    'Area_acres': areaAcres
  });

});

print('======================================');
print('FARM AREA INVENTORY');
print('======================================');

print('Farm areas:', farmInventory);


// =============================================================
// STEP 11: DEFINE MAP STYLES
// =============================================================

// Morogoro Region
var regionStyle = {
  color: '202020',
  fillColor: 'DCE8F5',
  width: 2
};

// Mvomero District
var districtStyle = {
  color: 'E67E22',
  fillColor: 'FCE8C3',
  width: 3
};

// All wards
var wardStyle = {
  color: '555555',
  fillColor: '00000000',
  width: 1
};

// Wards containing selected farms
var selectedWardStyle = {
  color: '2874A6',
  fillColor: 'AED6F133',
  width: 2
};


// =============================================================
// STEP 12: INITIALIZE MAIN MAP
// =============================================================

Map.clear();

// Satellite background with place labels.
Map.setOptions('HYBRID');

// Zoom to the study district.
Map.centerObject(mvomero, 10);

// Display native map controls, including scale control.
Map.setControlVisibility({
  zoomControl: true,
  mapTypeControl: true,
  scaleControl: true,
  layerList: true,
  fullscreenControl: true,
  drawingToolsControl: false
});


// =============================================================
// STEP 13: DISPLAY ADMINISTRATIVE BOUNDARIES
// =============================================================

// Morogoro Region
Map.addLayer(
  morogoro.style(regionStyle),
  {},
  '01 - Morogoro Region',
  false
);

// Mvomero District
Map.addLayer(
  mvomero.style(districtStyle),
  {},
  '02 - Mvomero District',
  true
);

// All wards within Mvomero
Map.addLayer(
  mvomeroWards.style(wardStyle),
  {},
  '03 - Ward Boundaries',
  true
);

// Wards intersecting farms
Map.addLayer(
  farmWards.style(selectedWardStyle),
  {},
  '04 - Selected Farm Wards',
  true
);


// =============================================================
// STEP 14: DISPLAY SIX FARM BOUNDARIES
// =============================================================

// FARM 1 MTWIBA
Map.addLayer(
  farm1.style({
    color: 'E31A1C',
    fillColor: 'E31A1C33',
    width: 3
  }),
  {},
  'F01 - FARM 1 MTWIBA',
  true
);

// FARM 2 DAKAWA
Map.addLayer(
  farm2.style({
    color: '1F78B4',
    fillColor: '1F78B433',
    width: 3
  }),
  {},
  'F02 - FARM 2 DAKAWA',
  true
);

// FARM 2 MTWIBA
Map.addLayer(
  farm3.style({
    color: '33A02C',
    fillColor: '33A02C33',
    width: 3
  }),
  {},
  'F03 - FARM 2 MTWIBA',
  true
);

// FARM 1 MKINDO
Map.addLayer(
  farm4.style({
    color: 'FF7F00',
    fillColor: 'FF7F0033',
    width: 3
  }),
  {},
  'F04 - FARM 1 MKINDO',
  true
);

// FARM 1 DAKAWA
Map.addLayer(
  farm5.style({
    color: '6A3D9A',
    fillColor: '6A3D9A33',
    width: 3
  }),
  {},
  'F05 - FARM 1 DAKAWA',
  true
);

// FARM 2 MKINDO
Map.addLayer(
  farm6.style({
    color: 'B15928',
    fillColor: 'B1592833',
    width: 3
  }),
  {},
  'F06 - FARM 2 MKINDO',
  true
);


// =============================================================
// STEP 15: FARM CENTROID MARKERS
// =============================================================

// Create centroid points to identify the farm locations.
// Click a point on the map and inspect its Farm_ID property.

var farmCentroids = farmInventory.map(function(feature) {

  var centroid = feature.geometry().centroid(1);

  return ee.Feature(centroid, {
    'Farm_ID': feature.get('Farm_ID'),
    'Farm_Name': feature.get('Farm_Name'),
    'Area_ha': feature.get('Area_ha'),
    'Area_acres': feature.get('Area_acres')
  });

});

Map.addLayer(
  farmCentroids.style({
    color: 'FFFFFF',
    pointSize: 6,
    pointShape: 'circle',
    width: 2
  }),
  {},
  'Farm Identification Points',
  true
);

print('Farm centroid points:', farmCentroids);


// =============================================================
// STEP 16: MAP TITLE
// =============================================================

var title = ui.Label({
  value: 'STUDY AREA AND SELECTED FARM BOUNDARIES',
  style: {
    fontWeight: 'bold',
    fontSize: '16px',
    color: '202020',
    backgroundColor: 'FFFFFF',
    padding: '8px',
    textAlign: 'center',
    stretch: 'horizontal'
  }
});

var subtitle = ui.Label({
  value: 'Mvomero District, Morogoro Region, Tanzania',
  style: {
    fontSize: '13px',
    color: '333333',
    backgroundColor: 'FFFFFF',
    padding: '5px',
    textAlign: 'center',
    stretch: 'horizontal'
  }
});

var titlePanel = ui.Panel({
  widgets: [title, subtitle],
  style: {
    position: 'top-center',
    width: '440px',
    padding: '4px',
    backgroundColor: 'FFFFFF'
  }
});

Map.add(titlePanel);


// =============================================================
// STEP 17: MAP LEGEND
// =============================================================

var legend = ui.Panel({
  style: {
    position: 'bottom-left',
    padding: '10px',
    width: '245px',
    backgroundColor: 'FFFFFF'
  }
});

legend.add(ui.Label({
  value: 'MAP LEGEND',
  style: {
    fontWeight: 'bold',
    fontSize: '14px',
    margin: '0 0 8px 0'
  }
}));


// Function for creating legend items.

function addLegendItem(color, description) {

  var colorBox = ui.Label({
    style: {
      backgroundColor: color,
      padding: '8px',
      margin: '0 8px 5px 0',
      border: '1px solid #444444'
    }
  });

  var label = ui.Label({
    value: description,
    style: {
      margin: '0 0 5px 0',
      fontSize: '12px'
    }
  });

  legend.add(ui.Panel({
    widgets: [colorBox, label],
    layout: ui.Panel.Layout.Flow('horizontal')
  }));

}


// Administrative legend
addLegendItem('#DCE8F5', 'Morogoro Region');
addLegendItem('#FCE8C3', 'Mvomero District');
addLegendItem('#000000', 'Ward Boundaries');
addLegendItem('#AED6F1', 'Selected Farm Wards');

legend.add(ui.Label({
  value: 'FARM BOUNDARIES',
  style: {
    fontWeight: 'bold',
    fontSize: '12px',
    margin: '8px 0 5px 0'
  }
}));

// Farm legend
addLegendItem('#E31A1C', 'F01 - FARM 1 MTWIBA');
addLegendItem('#1F78B4', 'F02 - FARM 2 DAKAWA');
addLegendItem('#33A02C', 'F03 - FARM 2 MTWIBA');
addLegendItem('#FF7F00', 'F04 - FARM 1 MKINDO');
addLegendItem('#6A3D9A', 'F05 - FARM 1 DAKAWA');
addLegendItem('#B15928', 'F06 - FARM 2 MKINDO');

Map.add(legend);


// =============================================================
// STEP 18: NORTH ARROW
// =============================================================

var northArrow = ui.Panel({
  widgets: [

    ui.Label({
      value: 'N',
      style: {
        fontWeight: 'bold',
        fontSize: '18px',
        textAlign: 'center',
        margin: '0'
      }
    }),

    ui.Label({
      value: '▲',
      style: {
        fontSize: '25px',
        color: '000000',
        textAlign: 'center',
        margin: '0'
      }
    })

  ],

  style: {
    position: 'top-right',
    padding: '6px',
    backgroundColor: 'FFFFFF'
  }
});

Map.add(northArrow);


// =============================================================
// STEP 19: LOCATION INSET MAP
// =============================================================

// Create a small map showing Morogoro Region and Mvomero
// District within the regional boundary.

var insetMap = ui.Map();

insetMap.setOptions('ROADMAP');

insetMap.centerObject(morogoro, 7);

insetMap.setControlVisibility({
  all: false
});

// Show regional boundary.
insetMap.addLayer(
  morogoro.style({
    color: '222222',
    fillColor: 'DCE8F5',
    width: 2
  }),
  {},
  'Morogoro Region'
);

// Highlight Mvomero.
insetMap.addLayer(
  mvomero.style({
    color: 'FF0000',
    fillColor: 'FF000055',
    width: 3
  }),
  {},
  'Mvomero District'
);

var insetTitle = ui.Label({
  value: 'LOCATION INSET',
  style: {
    fontWeight: 'bold',
    fontSize: '11px',
    textAlign: 'center',
    stretch: 'horizontal',
    backgroundColor: 'FFFFFF',
    padding: '4px'
  }
});

var insetPanel = ui.Panel({
  widgets: [
    insetTitle,
    insetMap
  ],
  style: {
    position: 'bottom-right',
    width: '260px',
    height: '205px',
    backgroundColor: 'FFFFFF',
    padding: '4px'
  }
});

Map.add(insetPanel);


// =============================================================
// STEP 20: MAP INFORMATION
// =============================================================

var information = ui.Panel({
  style: {
    position: 'top-left',
    padding: '8px',
    width: '285px',
    backgroundColor: 'FFFFFF'
  }
});

information.add(ui.Label({
  value: 'MAP INFORMATION',
  style: {
    fontWeight: 'bold',
    fontSize: '13px',
    margin: '0 0 6px 0'
  }
}));

information.add(ui.Label({
  value: 'Study area: Mvomero District',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Region: Morogoro, Tanzania',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Coordinate system: WGS 84 (EPSG:4326)',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Regional/district source: FAO GAUL 2025',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Ward source: tz_wards_2022_gee',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Farm source: Manually delineated polygons',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Platform: Google Earth Engine',
  style: {fontSize: '11px'}
}));

information.add(ui.Label({
  value: 'Map preparation year: 2026',
  style: {fontSize: '11px'}
}));

Map.add(information);


// =============================================================
// STEP 21: FINAL MAP INFORMATION
// =============================================================

print('======================================');
print('FINAL STUDY AREA MAP INFORMATION');
print('======================================');

print('Study Region: Morogoro');

print('Study District: Mvomero');

print('Number of uploaded farm features:',
      farms.size());

print('Number of farm features in Mvomero:',
      farmsInDistrict.size());

print('Number of wards in Mvomero:',
      mvomeroWards.size());

print('Number of wards intersecting selected farms:',
      farmWards.size());

print('Farm inventory with area:', farmInventory);

print('Selected farm wards:', farmWards);

print('======================================');
print('MAP PREPARATION COMPLETE');
print('======================================');



// =============================================================
// STEP 22: EXPORT STUDY AREA MAP AS PNG
// =============================================================

// Create a white background.
var background = ee.Image.constant([250, 250, 250])
  .rename(['R', 'G', 'B'])
  .toByte();

// Function to create a transparent polygon fill.
function polygonFill(collection, color) {
  var image = ee.Image().byte().paint(collection, 1);
  return image.updateMask(image.eq(1))
    .visualize({palette: [color]});
}

// Function to create transparent boundary lines.
function polygonOutline(collection, color, width) {
  var image = ee.Image().byte().paint(collection, 1, width);
  return image.updateMask(image.eq(1))
    .visualize({palette: [color]});
}

// Start with the background.
var finalMap = background.visualize({
  bands: ['R', 'G', 'B']
});

// Add Morogoro Region.
finalMap = finalMap.blend(
  polygonFill(morogoro, 'DCE8F5')
);

// Add Mvomero District.
finalMap = finalMap.blend(
  polygonFill(mvomero, 'FCE8C3')
);

// Add ward boundaries.
finalMap = finalMap.blend(
  polygonOutline(mvomeroWards, '555555', 1)
);

// Highlight wards containing farms.
finalMap = finalMap.blend(
  polygonFill(farmWards, 'AED6F1')
);

// Add farm boundaries individually.
finalMap = finalMap.blend(
  polygonOutline(farm1, 'E31A1C', 3)
);

finalMap = finalMap.blend(
  polygonOutline(farm2, '1F78B4', 3)
);

finalMap = finalMap.blend(
  polygonOutline(farm3, '33A02C', 3)
);

finalMap = finalMap.blend(
  polygonOutline(farm4, 'FF7F00', 3)
);

finalMap = finalMap.blend(
  polygonOutline(farm5, '6A3D9A', 3)
);

finalMap = finalMap.blend(
  polygonOutline(farm6, 'B15928', 3)
);

// Add the district boundary again so it remains visible.
finalMap = finalMap.blend(
  polygonOutline(mvomero, '222222', 3)
);


// =============================================================
// EXPORT SETTINGS
// =============================================================

// Export region: Mvomero District with a small margin.
var exportRegion = mvomero.geometry().bounds()
  .buffer(1500)
  .bounds();

// Display export preview.
Map.addLayer(finalMap, {}, 'PNG Export Preview', false);

// Export to Google Drive.
Export.image.toDrive({
  image: finalMap,
  description: 'AGE418_Mvomero_Study_Area_Map',
  folder: 'AGE418_Assignment_2',
  fileNamePrefix: 'AGE418_Study_Area_Map',
  region: exportRegion,
  crs: 'EPSG:32737',
  scale: 10,
  maxPixels: 1e13,
  fileFormat: 'GeoTIFF'
});

print('Map export task created.');

