import 'dart:io';

import 'both.dart';

/// With `--close` it goes as soon as it has drawn its first frame, so that a command can start it.
Future<void> main(List<String> args) async {
  runApp(const Application());
  if (!args.contains('--close')) return;
  await WidgetsBinding.instance.waitUntilFirstFrameRasterized;
  exit(0);
}

class Application extends StatefulWidget {
  const Application({super.key});

  @override
  State<Application> createState() => _ApplicationState();
}

class _ApplicationState extends State<Application> {
  var notify = false;

  @override
  Widget build(BuildContext context) => PmTheme(
    child: MaterialApp(
      title: 'An application outside pickman',
      home: Scaffold(
        appBar: AppBar(title: const Text('An application outside pickman')),
        body: Column(
          children: [
            PmButton(
              label: 'Turn on',
              onPress: () => setState(() => notify = true),
            ),
            PmSwitch(
              label: 'Notifications',
              checked: notify,
              onCheckedChange: (value) => setState(() => notify = value),
            ),
            // The same value once more, in the Switch of Material.
            Switch(
              value: notify,
              onChanged: (value) => setState(() => notify = value),
            ),
          ],
        ),
      ),
    ),
  );
}
