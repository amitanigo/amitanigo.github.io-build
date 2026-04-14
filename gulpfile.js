/*
 * Global variables
 */
const gulp         = require('gulp');
const bulkSass     = require('gulp-sass-bulk-import');
const sass         = require('gulp-sass')(require('sass'));
const browserSync  = require('browser-sync').create();
const plumber      = require('gulp-plumber');
const notify       = require('gulp-notify');
const imagemin     = require('gulp-imagemin');
const pngquant     = require('imagemin-pngquant');
const postcss      = require('gulp-postcss');
const autoprefixer = require('autoprefixer');
const source       = require('vinyl-source-stream');
const browserify   = require('browserify');
const babelify     = require('babelify');
const browserifyShim = require('browserify-shim');
const watchify     = require('watchify');
const useref       = require('gulp-useref');
const gulpif       = require('gulp-if');
const uglify       = require('gulp-uglify');
const minifyCss    = require('gulp-cssnano');
const del          = require('del');
const fs           = require('fs');
const pug          = require('gulp-pug');
const data         = require('gulp-data');
const sourcemaps   = require('gulp-sourcemaps');
const path         = require('path');

const paths = {
  rootDir   : 'dev',
  dstrootDir: 'htdocs',
  srcDir    : 'dev/images',
  dstDir    : 'htdocs/images',
  serverDir : 'localhost',
  json      : 'dev/pug/_data'
};

/*
 * Sass
 */
function scss() {
  return gulp.src(paths.rootDir + '/src/styles/**/*.scss')
    .pipe(plumber({
      errorHandler: notify.onError('Error: <%= error.message %>')
    }))
    .pipe(sourcemaps.init())
    .pipe(bulkSass())
    .pipe(sass({ outputStyle: 'expanded' }).on('error', sass.logError))
    .pipe(postcss([ autoprefixer() ]))
    .pipe(sourcemaps.write('./'))
    .pipe(gulp.dest(paths.rootDir + '/css'));
}

/*
 * JavaScript
 */
function createBundler(watching) {
  const option = {
    bundleOption: {
      cache: {}, packageCache: {}, fullPaths: false,
      debug: true,
      entries: paths.rootDir + '/src/scripts/main.js',
      extensions: ['js']
    },
    dest    : paths.rootDir + '/js',
    filename: 'bundle.js'
  };

  const b = browserify(option.bundleOption)
    .transform(babelify.configure({
      compact : false,
      presets : ['@babel/preset-env']
    }))
    .transform(browserifyShim);

  const bundle = function() {
    return b.bundle()
      .pipe(plumber({
        errorHandler: notify.onError('Error: <%= error.message %>')
      }))
      .pipe(source(option.filename))
      .pipe(gulp.dest(option.dest));
  };

  if (watching) {
    const bundler = watchify(b);
    bundler.on('update', bundle);
  }

  return bundle;
}

function js()      { return createBundler(false)(); }
function jsWatch() { return createBundler(true)(); }

/*
 * Imagemin
 */
function images() {
  return gulp.src(paths.srcDir + '/**/*.+(jpg|jpeg|png|gif|svg|ico)')
    .pipe(plumber({
      errorHandler: notify.onError('Error: <%= error.message %>')
    }))
    .pipe(imagemin([
      pngquant({ quality: [0.65, 0.80], speed: 1 })
    ]))
    .pipe(gulp.dest(paths.dstDir));
}

/*
 * Useref (HTML結合・圧縮)
 */
function html() {
  return gulp.src(paths.rootDir + '/**/*.+(html|php)')
    .pipe(useref({ searchPath: ['.', 'dev'] }))
    .pipe(gulpif('*.js', uglify()))
    .pipe(gulpif('*.css', minifyCss()))
    .pipe(gulp.dest(paths.dstrootDir));
}

/*
 * Pug
 */
function pugTask() {
  return gulp.src([
    paths.rootDir + '/pug/**/*.pug',
    '!' + paths.rootDir + '/pug/**/_*.pug'
  ])
    .pipe(plumber({
      errorHandler: notify.onError('Error: <%= error.message %>')
    }))
    .pipe(data(function(file) {
      const locals = JSON.parse(fs.readFileSync(paths.json + '/site.json'));
      locals.relativePath = path.relative(file.base, file.path.replace(/.pug$/, '.html'));
      return { 'site': locals };
    }))
    .pipe(pug({ pretty: '\t' }))
    .pipe(gulp.dest(paths.rootDir));
}

/*
 * Browser-sync
 */
function serve(done) {
  browserSync.init({
    server: {
      baseDir: paths.rootDir,
      routes : { '/node_modules': 'node_modules' }
    },
    notify: true
  });
  done();
}

function reload(done) {
  browserSync.reload();
  done();
}

/*
 * Watch
 */
function watchFiles() {
  const bsList = [
    paths.rootDir + '/**/*.html',
    paths.rootDir + '/**/*.php',
    paths.rootDir + '/js/**/*.js',
    paths.rootDir + '/css/*.css'
  ];
  gulp.watch(paths.rootDir + '/pug/**/*.pug',        gulp.series(pugTask, reload));
  gulp.watch(paths.rootDir + '/src/styles/**/*.scss', gulp.series(scss, reload));
  gulp.watch(paths.rootDir + '/src/scripts/**/*.js',  gulp.series(js, reload));
  gulp.watch(paths.rootDir + '/pug/**/*.json',        gulp.series(pugTask, reload));
  gulp.watch(bsList, reload);
}

/*
 * Clean
 */
function clean() {
  return del([paths.dstrootDir]);
}

/*
 * Devcopy
 */
function devcopy() {
  return gulp.src([
    paths.rootDir + '/**/*.*',
    '!' + paths.rootDir + '/pug/**',
    '!' + paths.rootDir + '/src/**',
    '!' + paths.rootDir + '/images/**',
    '!' + paths.rootDir + '/**/*.html'
  ], { dot: true })
    .pipe(gulp.dest(paths.dstrootDir));
}

/*
 * Export tasks
 */
exports.scss   = scss;
exports.js     = js;
exports.images = images;
exports.html   = html;
exports.pug    = pugTask;
exports.clean  = clean;

// gulp (default) — 開発サーバー起動 + watch
exports.default = gulp.series(serve, gulp.parallel(watchFiles, jsWatch));

// gulp build — 本番ビルド
exports.build = gulp.series(
  clean,
  gulp.parallel(scss, js, pugTask),
  gulp.parallel(html, images, devcopy)
);
