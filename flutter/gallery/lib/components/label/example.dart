import 'package:flutter/widgets.dart';
import 'package:pickman/pickman.dart';

Widget example(BuildContext context) => const _Terms();

/// The application holds the value and the focus.
class _Terms extends StatefulWidget {
  const _Terms();

  @override
  State<_Terms> createState() => _TermsState();
}

class _TermsState extends State<_Terms> {
  var accepted = false;
  final terms = FocusNode();

  @override
  void dispose() {
    terms.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      // example
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        spacing: PmTheme.of(context).space.s6,
        children: [
          PmLabel(text: 'Accept terms', control: terms),
          PmCheckbox(
            label: 'Accept terms',
            labelHidden: true,
            checked: accepted,
            onCheckedChange: (value) => setState(() => accepted = value),
            focusNode: terms,
          ),
        ],
      );
  // end of example
}
