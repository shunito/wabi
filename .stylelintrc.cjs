module.exports = {
    extends: [
      "stylelint-config-standard-scss",
      "stylelint-config-recess-order",
      "stylelint-config-prettier-scss",
    ],
    rules: {
      "scss/at-rule-no-unknown": [
        true,
        {
          ignoreAtRules: ["apply", "layer","container", "responsive", "screen"],
        },
      ],
    },
  };