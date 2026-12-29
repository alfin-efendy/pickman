import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _WithCheckbox();

class _WithCheckbox extends StatefulWidget {
  const _WithCheckbox();

  @override
  State<_WithCheckbox> createState() => _WithCheckboxState();
}

class _WithCheckboxState extends State<_WithCheckbox> {
  var accepted = false;
  final _focus = FocusNode();

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      // example
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          PmLabel(text: 'Accept terms', control: _focus),
          const SizedBox(height: 12),
          PmCheckbox(
            label: 'Accept terms',
            labelHidden: true,
            checked: accepted,
            onCheckedChange: (value) => setState(() => accepted = value),
            focusNode: _focus,
          ),
        ],
      );
  // end of example
}
