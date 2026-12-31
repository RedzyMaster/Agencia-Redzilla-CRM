-- Lo que tenía cada agente antes de encender el entrenamiento de la cuenta, para devolvérselo al apagarlo.
ALTER TABLE "AiAgent" ADD COLUMN "trainingBefore" BOOLEAN;
