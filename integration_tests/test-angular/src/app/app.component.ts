import { Component } from '@angular/core';
import type { Bag } from '@fixture/alpha';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrl: './app.component.scss'
})
export class AppComponent {
    title = 'xml-core-test-angular';
    xmlReport: Bag | undefined;
}
