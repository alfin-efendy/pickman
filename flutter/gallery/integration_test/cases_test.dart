// The cases on a device, where time is real: `flutter test integration_test`, with `-d` and the name
// of a device where several are there.

import 'package:integration_test/integration_test.dart';

import '../test/cases_test.dart' as cases;

Future<void> main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  return cases.main();
}
