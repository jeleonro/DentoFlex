import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import {
  IonContent,
  IonButton,
  IonInput,
  IonIcon,
  IonSpinner,
  ToastController,
  IonItem,
  IonBackButton,
  IonToolbar,
  IonButtons,
  IonHeader,
} from '@ionic/angular/standalone';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-recuperar-contrasena',
  templateUrl: './recuperar-contrasena.page.html',
  styleUrls: ['./recuperar-contrasena.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    CommonModule,
    FormsModule,
    IonButton,
    IonInput,
    IonIcon,
    IonSpinner,
    RouterModule,
    IonItem,
    IonBackButton,
    IonButtons,
    IonHeader,
    IonToolbar,
  ],
})
export class RecuperarContrasenaPage {
  email = '';
  cargando = false;

  constructor(
    private auth: AuthService,
    private toastController: ToastController,
  ) {}

  async recuperarContrasena() {
    if (!this.email) {
      const toast = await this.toastController.create({
        message: 'Ingrese su correo electrónico.',
        duration: 2000,
        color: 'warning',
      });
      await toast.present();
      return;
    }

    this.cargando = true;

    this.auth.forgotPassword(this.email).subscribe({
      next: async (res: any) => {
        this.cargando = false;

        const toast = await this.toastController.create({
          message: res.message || 'Se envió el enlace de recuperación.',
          duration: 3000,
          color: 'success',
        });

        await toast.present();
      },

      error: async (err) => {
        this.cargando = false;

        const toast = await this.toastController.create({
          message: err.error?.message || 'No fue posible enviar el correo.',
          duration: 3000,
          color: 'danger',
        });

        await toast.present();
      },
    });
  }
}
