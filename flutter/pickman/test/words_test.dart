import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';
import 'package:pickman/src/behavior/results.dart';

// That a list without `back` does not compile is proven in tools/generate/writers/words.test.ts:
// a file that must not compile cannot stand in this package.

const own = PmWords(
  close: 'Tutup',
  back: 'Kembali',
  noResults: 'Tidak ada hasil',
  oneResult: 'Satu hasil',
  results: 'Ada {count} hasil',
  loading: 'Memuat',
  notifications: 'Pemberitahuan',
  cut: 'Potong',
  copy: 'Salin',
  paste: 'Tempel',
  selectAll: 'Pilih semua',
);

void main() {
  test('the words of the kit are the English texts of components.md', () {
    const words = PmWords.english;
    final given = {
      'close': words.close,
      'back': words.back,
      'noResults': words.noResults,
      'oneResult': words.oneResult,
      'results': words.results,
      'loading': words.loading,
      'notifications': words.notifications,
      'cut': words.cut,
      'copy': words.copy,
      'paste': words.paste,
      'selectAll': words.selectAll,
    };
    expect(given, {
      'close': 'Close',
      'back': 'Back',
      'noResults': 'No results',
      'oneResult': '1 result',
      'results': '{count} results',
      'loading': 'Loading',
      'notifications': 'Notifications',
      'cut': 'Cut',
      'copy': 'Copy',
      'paste': 'Paste',
      'selectAll': 'Select all',
    });
  });

  test('resultsText says no results, one result, or their number', () {
    expect(
      [0, 1, 2, 1284].map((count) => resultsText(PmWords.english, count)),
      ['No results', '1 result', '2 results', '1284 results'],
    );
  });

  test('resultsText takes the words of the application', () {
    expect([0, 1, 2].map((count) => resultsText(own, count)), [
      'Tidak ada hasil',
      'Satu hasil',
      'Ada 2 hasil',
    ]);
  });
}
