/***************************************************************
 AGE 418 - PRACTICAL ASSIGNMENT 2
 STEP 2: FIVE-YEAR SEASONAL RAINFALL INVESTIGATION
 Farms: 9 (Chanzuru, Rudewa, Magole) | 2021-2025 | CHIRPS DAILY
***************************************************************/

// ===== 1. ASSETS =====
var project = 'projects/shepherd-assg-02/assets/';

// DAKAWA FARMS
var farm1 = ee.FeatureCollection(project + 'FARM_1_DAKAWA');
var farm2 = ee.FeatureCollection(project + 'FARM_2_DAKAWA');

// MKINDO FARMS
var farm3 = ee.FeatureCollection(project + 'FARM_1_MKINDO');
var farm4 = ee.FeatureCollection(project + 'FARM_2_MKINDO');

// MTIBWA FARMS
var farm5 = ee.FeatureCollection(project + 'FARM_1_MTWIBA');
var farm6 = ee.FeatureCollection(project + 'FARM_2_MTWIBA');

// TANZANIA WARD BOUNDARIES
var wards = ee.FeatureCollection(
  project + 'tz_wards_2022_gee'
);
var wardNames = ['Dakawa', 'Mkindo', 'Mtwiba'];

// one feature per farm, with its ID and ward
function tagFarm(collection, id, wardName) {
  return ee.Feature(collection.geometry(), {Farm_ID: id, Ward: wardName});
}
var farms = ee.FeatureCollection([
  tagFarm(farm1, 'FARM_1_DAKAWA', 'Dakawa'),
  tagFarm(farm2, 'FARM_2_DAKAWA', 'Dakawa'),
  tagFarm(farm3, 'FARM_1_MKINDO', 'Mkindo'),
  tagFarm(farm4, 'FARM_2_MKINDO', 'Mkindo'),
  tagFarm(farm5, 'FARM_1_MTWIBA', 'Mtwiba'),
  tagFarm(farm6, 'FARM_2_MTWIBA', 'Mtwiba'),
]);

// Combined farm footprints per ward (NOT the whole ward)
var footprints = ee.FeatureCollection(wardNames.map(function(w) {
  return ee.Feature(farms.filter(ee.Filter.eq('Ward', w)).geometry(), {Ward: w});
}));
var mapArea = farms.geometry().bounds().buffer(8000).bounds();
var SCALE = 100;  // farms are far smaller than a CHIRPS pixel (~5.5 km)

print('Farm count (must be 9):', farms.size());

// ===== 2. SEASONS (candidate windows; justify with Graphs 1 and 2) =====
// end month is exclusive; 13 means up to 31 December of the same year
var seasons = [
  {name: 'Masika', startMonth: 3,  endMonth: 6},
  {name: 'Vuli',   startMonth: 10, endMonth: 13}
];
var years = [2021, 2022, 2023, 2024, 2025];

function seasonDates(year, s) {
  var start = ee.Date.fromYMD(year, s.startMonth, 1);
  var end = start.advance(s.endMonth - s.startMonth, 'month');
  return {start: start, end: end};
}

var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY')
  .filterDate('2021-01-01', '2026-05-01')
  .select('precipitation');

// ===== 3. MONTHLY RAINFALL IMAGES =====
var monthlyImages = ee.ImageCollection.fromImages(
  ee.List.sequence(0, 59).map(function(n) {
    var date = ee.Date('2021-01-01').advance(n, 'month');
    var next = date.advance(1, 'month');
    var daily = chirps.filterDate(date, next);
    return daily.sum().rename('rainfall_mm').set({
      'system:time_start': date.millis(),
      year: date.get('year'), month: date.get('month'),
      date: date.format('YYYY-MM'),
      valid_days: daily.size(),
      expected_days: next.difference(date, 'day')
    });
  }));

// ===== 4. MONTHLY TABLE BY WARD =====
var monthlyWard = monthlyImages.map(function(img) {
  return img.reduceRegions({collection: footprints, reducer: ee.Reducer.mean(), scale: SCALE})
    .map(function(f) {
      return f.set({year: img.get('year'), month: img.get('month'), date: img.get('date'),
        rainfall_mm: f.get('mean'), valid_days: img.get('valid_days'),
        expected_days: img.get('expected_days')});
    });
}).flatten();

// ===== 5. SEASONAL TABLES =====
function seasonal(collection) {
  var out = ee.FeatureCollection([]);
  years.forEach(function(year) {
    seasons.forEach(function(s) {
      var d = seasonDates(year, s);
      var daily = chirps.filterDate(d.start, d.end);
      var stats = daily.sum().reduceRegions({
        collection: collection, reducer: ee.Reducer.mean(), scale: SCALE, tileScale: 4
      }).map(function(f) {
        var v = f.get('mean');
        return f.set({year: year, season: s.name,
          start_date: d.start.format('YYYY-MM-dd'),
          end_date: d.end.advance(-1, 'day').format('YYYY-MM-dd'),
          rainfall_mm: v,
          valid_daily_images: daily.size(),
          expected_days: d.end.difference(d.start, 'day'),
          missing_flag: ee.Algorithms.If(ee.Algorithms.IsEqual(v, null), 'MISSING', 'AVAILABLE')
        });
      });
      out = out.merge(stats);
    });
  });
  return out;
}
var farmResults = seasonal(farms);
var wardResults = seasonal(footprints);
print('TABLE 1: farm seasonal rainfall', farmResults);
print('TABLE 2: ward seasonal rainfall', wardResults);

// ===== 6. GRAPHS =====
var yearAxis = {title: 'Year', format: '####', ticks: years};

print('GRAPH 1: monthly rainfall 2021-2025', ui.Chart.image.series({
  imageCollection: monthlyImages.select('rainfall_mm'),
  region: farms.geometry(), reducer: ee.Reducer.mean(), scale: SCALE,
  xProperty: 'system:time_start'
}).setChartType('ColumnChart').setOptions({
  title: 'Monthly Rainfall (2021-2025)', legend: {position: 'none'},
  hAxis: {title: 'Month', format: 'MMM yyyy'}, vAxis: {title: 'Rainfall (mm)'}
}));

var climatology = ee.FeatureCollection(ee.List.sequence(1, 12).map(function(m) {
  return ee.Feature(null, {month: m,
    rainfall_mm: monthlyWard.filter(ee.Filter.eq('month', m)).aggregate_mean('rainfall_mm')});
}));
print('GRAPH 2: average rainfall per calendar month', ui.Chart.feature.byFeature(
  climatology, 'month', ['rainfall_mm']).setChartType('ColumnChart').setOptions({
    title: 'Mean Monthly Rainfall (2021-2025)', legend: {position: 'none'},
    hAxis: {title: 'Month', format: '##', ticks: [1,2,3,4,5,6,7,8,9,10,11,12]},
    vAxis: {title: 'Rainfall (mm)'}
  }));

seasons.forEach(function(s, i) {
  print('GRAPH ' + (i + 3) + ': ' + s.name + ' by ward', ui.Chart.feature.groups(
    wardResults.filter(ee.Filter.eq('season', s.name)), 'year', 'rainfall_mm', 'Ward')
    .setChartType('LineChart').setOptions({
      title: s.name + ' Rainfall by Ward', hAxis: yearAxis,
      vAxis: {title: 'Rainfall (mm)'}, lineWidth: 2, pointSize: 6
    }));
});

// one mean value per year and season
var seasonMeans = ee.FeatureCollection(ee.List(years).map(function(y) {
  var yearData = farmResults.filter(ee.Filter.eq('year', y));
  return ee.Feature(null, {year: y,
    Masika: yearData.filter(ee.Filter.eq('season', 'Masika')).aggregate_mean('rainfall_mm'),
    Vuli: yearData.filter(ee.Filter.eq('season', 'Vuli')).aggregate_mean('rainfall_mm')});
}));
print('GRAPH 5: Masika vs Vuli', ui.Chart.feature.byFeature(seasonMeans, 'year', ['Masika', 'Vuli'])
  .setChartType('ColumnChart').setOptions({
    title: 'Mean Farm Rainfall: Masika vs Vuli', hAxis: yearAxis,
    vAxis: {title: 'Rainfall (mm)'}, colors: ['#1565C0', '#F9A825']
  }));

print('GRAPH 6: monthly comparison of wards', ui.Chart.feature.groups(
  monthlyWard, 'date', 'rainfall_mm', 'Ward').setChartType('LineChart').setOptions({
    title: 'Monthly Rainfall by Ward', hAxis: {title: 'Month'},
    vAxis: {title: 'Rainfall (mm)'}, lineWidth: 2
  }));

// ===== 7. MAPS AND GEOTIFF EXPORTS =====
var vis = {min: 0, max: 800, palette: ['ffffff', 'add8e6', '0000ff', '00008b', '800080']};
var farmWards = wards.filterBounds(farms.map(function(f) { return f.centroid(1); }).geometry());
Map.centerObject(farms, 11);

years.forEach(function(year) {
  seasons.forEach(function(s) {
    var d = seasonDates(year, s);
    var image = chirps.filterDate(d.start, d.end).sum().rename('rainfall_mm')
      .toFloat().clip(mapArea);
    var name = s.name + '_Rainfall_' + year;
    Map.addLayer(image, vis, name, year === 2025 && s.name === 'Masika', 0.7);
    Export.image.toDrive({
      image: image, description: name, fileNamePrefix: name,
      folder: 'AGE418_Rainfall_Results', region: mapArea,
      crs: 'EPSG:4326', crsTransform: [0.05, 0, -180, 0, -0.05, 50],  // native CHIRPS grid
      fileFormat: 'GeoTIFF'
    });
  });
});

Map.addLayer(farmWards.style({color: '000000', fillColor: '00000000', width: 2}), {}, 'Selected wards');
Map.addLayer(farms.style({color: 'FF0000', fillColor: '00000000', width: 2}), {}, 'Nine farms');

var legend = ui.Panel({style: {position: 'bottom-left', padding: '8px'}});
legend.add(ui.Label('Seasonal rainfall (mm), 0 to 800', {fontWeight: 'bold'}));
legend.add(ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('longitude').visualize({min: 0, max: 1, palette: vis.palette}),
  params: {bbox: [0, 0, 1, 0.1], dimensions: '200x20', format: 'png'}
}));
legend.add(ui.Label('0 (white)  to  800 (purple)'));
Map.add(legend);

// ===== 8. CSV EXPORTS =====
function toCSV(data, name, columns) {
  Export.table.toDrive({collection: data, description: name, fileNamePrefix: name,
    folder: 'AGE418_Rainfall_Results', fileFormat: 'CSV', selectors: columns});
}
var cols = ['year', 'season', 'start_date', 'end_date', 'rainfall_mm',
            'valid_daily_images', 'expected_days', 'missing_flag'];
toCSV(farmResults, 'Farm_Seasonal_Rainfall_2021_2025', ['Farm_ID', 'Ward'].concat(cols));
toCSV(wardResults, 'Ward_Seasonal_Rainfall_2021_2025', ['Ward'].concat(cols));
toCSV(monthlyWard, 'Monthly_Ward_Rainfall_2021_2025',
      ['Ward', 'year', 'month', 'date', 'rainfall_mm', 'valid_days', 'expected_days']);

// Monthly rainfall, all nine farms together
var monthlyTable = monthlyImages.map(function(img) {
  return ee.Feature(null, {year: img.get('year'), month: img.get('month'), date: img.get('date'),
    rainfall_mm: img.reduceRegion({reducer: ee.Reducer.mean(), geometry: farms.geometry(),
      scale: SCALE, maxPixels: 1e13}).get('rainfall_mm'),
    valid_days: img.get('valid_days'), expected_days: img.get('expected_days')});
});
toCSV(ee.FeatureCollection(monthlyTable), 'Monthly_Rainfall_2021_2025',
      ['year', 'month', 'date', 'rainfall_mm', 'valid_days', 'expected_days']);