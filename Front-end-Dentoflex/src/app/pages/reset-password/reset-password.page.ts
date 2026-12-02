import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  IonContent,
  IonButton,
  IonInput,
  IonItem,
  IonLabel,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonToast,
} from '@ionic/angular/standalone';

import { supabase } from '../../config/supabase';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  templateUrl: './reset-password.page.html',
  styleUrls: ['./reset-password.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonButton,
    IonInput,
    IonItem,
    IonLabel,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonToast,
  ],
})
export class ResetPasswordPage implements OnInit {
  password = '';
  confirmPassword = '';

  mensaje = '';
  mostrarToast = false;
  colorToast = 'success';

  cargando = false;

  constructor(private router: Router) {}

  async ngOnInit() {
    // Si Supabase ya creó la sesión automáticamente desde el enlace
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      this.colorToast = 'danger';
      this.mensaje = 'El enlace de recuperación es inválido o ha expirado.';
      this.mostrarToast = true;

      setTimeout(() => {
        this.router.navigate(['/login']);
      }, 2500);

      return;
    }
  }

  async cambiarPassword() {
    if (!this.password || !this.confirmPassword) {
      this.colorToast = 'danger';
      this.mensaje = 'Complete todos los campos.';
      this.mostrarToast = true;
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.colorToast = 'danger';
      this.mensaje = 'Las contraseñas no coinciden.';
      this.mostrarToast = true;
      return;
    }

    if (this.password.length < 6) {
      this.colorToast = 'danger';
      this.mensaje = 'La contraseña debe tener al menos 6 caracteres.';
      this.mostrarToast = true;
      return;
    }

    this.cargando = true;

    const { error } = await supabase.auth.updateUser({
      password: this.password,
    });

    this.cargando = false;

    if (error) {
      this.colorToast = 'danger';
      this.mensaje = error.message;
      this.mostrarToast = true;

      return;
    }

    this.colorToast = 'success';
    this.mensaje = 'Contraseña actualizada correctamente.';
    this.mostrarToast = true;

    setTimeout(() => {
      this.router.navigate(['/login']);
    }, 2000);
  }
}
