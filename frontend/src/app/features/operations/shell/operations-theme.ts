import { Component, ViewEncapsulation } from '@angular/core';

@Component({
  selector: 'app-operations-theme',
  template: '<ng-content />',
  styleUrls: [
    '../../../../styles/operations/_tokens.scss',
    '../../../../styles/operations/_primitives.scss',
    '../../../../styles/operations/_typography.scss',
    '../../../../styles/operations/_dark-theme.scss',
  ],
  encapsulation: ViewEncapsulation.None,
})
export class OperationsTheme {}
